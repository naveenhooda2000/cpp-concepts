// mini::shared_ptr, mini::weak_ptr and mini::enable_shared_from_this — from scratch,
// built in docs/smart_pointers/shared_ptr.md and docs/smart_pointers/weak_ptr.md
#pragma once

#include <atomic>
#include <exception>
#include <type_traits>
#include <utility>

#include "unique_ptr.hpp"   // mini::default_delete, mini::unique_ptr

namespace mini {

template <class T> class shared_ptr;
template <class T> class weak_ptr;
template <class T> class enable_shared_from_this;

struct bad_weak_ptr : std::exception {
    const char* what() const noexcept override { return "mini::bad_weak_ptr"; }
};

namespace detail {

// --8<-- [start:control_block]
// One control block per owned object, shared by every shared_ptr and weak_ptr to it.
class control_block_base {
public:
    control_block_base() = default;
    control_block_base(const control_block_base&) = delete;
    control_block_base& operator=(const control_block_base&) = delete;

    void add_strong() noexcept { strong_.fetch_add(1, std::memory_order_relaxed); }
    void add_weak() noexcept { weak_.fetch_add(1, std::memory_order_relaxed); }

    void release_strong() noexcept {
        if (strong_.fetch_sub(1, std::memory_order_acq_rel) == 1) {
            destroy_object();   // last owner gone: destroy the object...
            release_weak();     // ...and drop the weak reference all owners shared
        }
    }

    void release_weak() noexcept {
        if (weak_.fetch_sub(1, std::memory_order_acq_rel) == 1)
            delete this;        // nobody refers to the control block any more
    }

    long use_count() const noexcept { return strong_.load(std::memory_order_relaxed); }
    // --8<-- [end:control_block]

    // --8<-- [start:try_add_strong]
    // weak_ptr::lock(): add an owner only if there still is one (never 0 → 1).
    bool try_add_strong() noexcept {
        long n = strong_.load(std::memory_order_relaxed);
        while (n != 0) {
            if (strong_.compare_exchange_weak(n, n + 1, std::memory_order_acquire,
                                              std::memory_order_relaxed))
                return true;
            // CAS failed: n now holds the fresh count, so just try again
        }
        return false;
    }
    // --8<-- [end:try_add_strong]

    // --8<-- [start:control_block_virtuals]
protected:
    virtual ~control_block_base() = default;

private:
    virtual void destroy_object() noexcept = 0;   // run the deleter / destructor

    std::atomic<long> strong_{1};   // number of shared_ptrs
    std::atomic<long> weak_{1};     // number of weak_ptrs, +1 while strong_ > 0
};
// --8<-- [end:control_block_virtuals]

// --8<-- [start:control_block_ptr]
// Created by shared_ptr(new T): the object lives in its own, separate allocation.
template <class T, class D>
class control_block_ptr final : public control_block_base {
public:
    control_block_ptr(T* p, D d) noexcept : ptr_(p), del_(std::move(d)) {}

private:
    void destroy_object() noexcept override { del_(ptr_); }

    T* ptr_;
    [[no_unique_address]] D del_;
};
// --8<-- [end:control_block_ptr]

// --8<-- [start:control_block_inplace]
// Created by make_shared: the object lives inside the control block itself.
template <class T>
class control_block_inplace final : public control_block_base {
public:
    template <class... Args>
    explicit control_block_inplace(Args&&... args) : obj_(std::forward<Args>(args)...) {}
    ~control_block_inplace() override {}   // obj_ was already destroyed by destroy_object()

    T* object() noexcept { return &obj_; }

private:
    void destroy_object() noexcept override { obj_.~T(); }

    union { T obj_; };   // a union member is never destroyed automatically
};
// --8<-- [end:control_block_inplace]

struct adopt_t {};   // tag: "this control block reference is already counted"
inline constexpr adopt_t adopt{};

}  // namespace detail

template <class T>
class shared_ptr {
public:
    using element_type = T;

    // --8<-- [start:sp_construct]
    constexpr shared_ptr() noexcept = default;
    constexpr shared_ptr(std::nullptr_t) noexcept {}

    template <class U>
        requires std::is_convertible_v<U*, T*>
    explicit shared_ptr(U* p) : shared_ptr(p, default_delete<U>{}) {}

    template <class U, class D>
        requires std::is_convertible_v<U*, T*>
    shared_ptr(U* p, D d) : ptr_(p) {
        try {
            cb_ = new detail::control_block_ptr<U, D>(p, d);
        } catch (...) {
            d(p);   // allocating the control block failed: don't leak p
            throw;
        }
        hook_shared_from_this(p);
    }

    ~shared_ptr() {
        if (cb_) cb_->release_strong();
    }
    // --8<-- [end:sp_construct]

    // --8<-- [start:sp_copy]
    shared_ptr(const shared_ptr& other) noexcept : ptr_(other.ptr_), cb_(other.cb_) {
        if (cb_) cb_->add_strong();
    }

    shared_ptr(shared_ptr&& other) noexcept
        : ptr_(std::exchange(other.ptr_, nullptr)), cb_(std::exchange(other.cb_, nullptr)) {}

    // One assignment operator for copy AND move: the parameter is built by the copy
    // or move constructor, then we swap with it and its destructor releases our old value.
    shared_ptr& operator=(shared_ptr other) noexcept {
        swap(other);
        return *this;
    }

    void swap(shared_ptr& other) noexcept {
        std::swap(ptr_, other.ptr_);
        std::swap(cb_, other.cb_);
    }
    // --8<-- [end:sp_copy]

    // --8<-- [start:sp_convert]
    // shared_ptr<derived> → shared_ptr<base>: same control block, converted pointer
    template <class U>
        requires std::is_convertible_v<U*, T*>
    shared_ptr(const shared_ptr<U>& other) noexcept : ptr_(other.ptr_), cb_(other.cb_) {
        if (cb_) cb_->add_strong();
    }

    template <class U>
        requires std::is_convertible_v<U*, T*>
    shared_ptr(shared_ptr<U>&& other) noexcept
        : ptr_(std::exchange(other.ptr_, nullptr)), cb_(std::exchange(other.cb_, nullptr)) {}

    // Aliasing: share ownership with `owner` but point at p (e.g. a member of *owner).
    template <class U>
    shared_ptr(const shared_ptr<U>& owner, T* p) noexcept : ptr_(p), cb_(owner.cb_) {
        if (cb_) cb_->add_strong();
    }

    // unique_ptr → shared_ptr: take over the object (and its deleter).
    template <class U, class D>
        requires std::is_convertible_v<U*, T*>
    shared_ptr(unique_ptr<U, D>&& up) : ptr_(up.get()) {
        if (!ptr_) return;
        cb_ = new detail::control_block_ptr<U, D>(up.get(), std::move(up.get_deleter()));
        (void)up.release();   // only now, after the allocation succeeded
        hook_shared_from_this(ptr_);
    }
    // --8<-- [end:sp_convert]

    // --8<-- [start:sp_from_weak]
    explicit shared_ptr(const weak_ptr<T>& w) {
        if (!w.cb_ || !w.cb_->try_add_strong()) throw bad_weak_ptr{};
        ptr_ = w.ptr_;
        cb_ = w.cb_;
    }
    // --8<-- [end:sp_from_weak]

    // --8<-- [start:sp_observers]
    T* get() const noexcept { return ptr_; }
    T& operator*() const noexcept { return *ptr_; }
    T* operator->() const noexcept { return ptr_; }
    explicit operator bool() const noexcept { return ptr_ != nullptr; }
    long use_count() const noexcept { return cb_ ? cb_->use_count() : 0; }

    void reset() noexcept { shared_ptr().swap(*this); }
    template <class U>
    void reset(U* p) { shared_ptr(p).swap(*this); }
    // --8<-- [end:sp_observers]

    friend bool operator==(const shared_ptr& a, const shared_ptr& b) noexcept {
        return a.get() == b.get();
    }
    friend bool operator==(const shared_ptr& p, std::nullptr_t) noexcept { return !p; }

private:
    template <class U> friend class shared_ptr;
    template <class U> friend class weak_ptr;
    template <class U, class... Args> friend shared_ptr<U> make_shared(Args&&...);

    // Adopts a reference that the caller already counted (make_shared, weak_ptr::lock).
    shared_ptr(detail::adopt_t, T* p, detail::control_block_base* cb) noexcept
        : ptr_(p), cb_(cb) {}

    // --8<-- [start:sp_hook]
    // If the object derives from enable_shared_from_this<Y>, point its weak_this_ at us.
    template <class Y>
    void hook_shared_from_this(const enable_shared_from_this<Y>* base) noexcept {
        if (base && base->weak_this_.expired())
            base->weak_this_ = shared_ptr<Y>(*this, const_cast<Y*>(static_cast<const Y*>(base)));
    }
    void hook_shared_from_this(...) noexcept {}   // every other type: nothing to do
    // --8<-- [end:sp_hook]

    // --8<-- [start:sp_members]
    T* ptr_ = nullptr;                          // what get() returns
    detail::control_block_base* cb_ = nullptr;  // the shared counts
    // --8<-- [end:sp_members]
};

// --8<-- [start:weak_ptr]
template <class T>
class weak_ptr {
public:
    constexpr weak_ptr() noexcept = default;

    template <class U>
        requires std::is_convertible_v<U*, T*>
    weak_ptr(const shared_ptr<U>& s) noexcept : ptr_(s.ptr_), cb_(s.cb_) {
        if (cb_) cb_->add_weak();
    }

    weak_ptr(const weak_ptr& other) noexcept : ptr_(other.ptr_), cb_(other.cb_) {
        if (cb_) cb_->add_weak();
    }
    weak_ptr(weak_ptr&& other) noexcept
        : ptr_(std::exchange(other.ptr_, nullptr)), cb_(std::exchange(other.cb_, nullptr)) {}

    weak_ptr& operator=(weak_ptr other) noexcept {   // same copy-and-swap trick
        swap(other);
        return *this;
    }

    ~weak_ptr() {
        if (cb_) cb_->release_weak();
    }

    long use_count() const noexcept { return cb_ ? cb_->use_count() : 0; }
    bool expired() const noexcept { return use_count() == 0; }

    shared_ptr<T> lock() const noexcept {
        if (cb_ && cb_->try_add_strong())
            return shared_ptr<T>(detail::adopt, ptr_, cb_);
        return nullptr;
    }

    void reset() noexcept { weak_ptr().swap(*this); }
    void swap(weak_ptr& other) noexcept {
        std::swap(ptr_, other.ptr_);
        std::swap(cb_, other.cb_);
    }

private:
    template <class U> friend class shared_ptr;

    T* ptr_ = nullptr;                          // never dereferenced directly
    detail::control_block_base* cb_ = nullptr;
};
// --8<-- [end:weak_ptr]

// --8<-- [start:esft]
template <class T>
class enable_shared_from_this {
public:
    shared_ptr<T> shared_from_this() { return shared_ptr<T>(weak_this_); }   // may throw
    weak_ptr<T> weak_from_this() noexcept { return weak_this_; }

protected:
    enable_shared_from_this() noexcept = default;
    enable_shared_from_this(const enable_shared_from_this&) noexcept {}   // a copy is a new object:
    enable_shared_from_this& operator=(const enable_shared_from_this&) noexcept {   // don't copy
        return *this;                                                                // weak_this_
    }
    ~enable_shared_from_this() = default;

private:
    template <class U> friend class shared_ptr;

    mutable weak_ptr<T> weak_this_;   // set by the first shared_ptr that owns *this
};
// --8<-- [end:esft]

// --8<-- [start:make_shared]
template <class T, class... Args>
shared_ptr<T> make_shared(Args&&... args) {
    // ONE allocation holds both the counts and the object.
    auto* cb = new detail::control_block_inplace<T>(std::forward<Args>(args)...);
    shared_ptr<T> sp(detail::adopt, cb->object(), cb);
    sp.hook_shared_from_this(sp.ptr_);
    return sp;
}
// --8<-- [end:make_shared]

}  // namespace mini
