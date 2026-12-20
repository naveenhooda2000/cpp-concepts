// mini::unique_ptr — a from-scratch std::unique_ptr, built in docs/smart_pointers/unique_ptr.md
#pragma once

#include <cstddef>       // std::size_t, std::nullptr_t
#include <type_traits>
#include <utility>       // std::exchange, std::forward, std::move, std::swap

namespace mini {

// --8<-- [start:default_delete]
template <class T>
struct default_delete {
    constexpr default_delete() noexcept = default;

    // Lets a default_delete<derived> convert to a default_delete<base>.
    template <class U>
        requires std::is_convertible_v<U*, T*>
    default_delete(const default_delete<U>&) noexcept {}

    void operator()(T* p) const noexcept {
        static_assert(sizeof(T) > 0, "can't delete a pointer to an incomplete type");
        delete p;
    }
};

template <class T>
struct default_delete<T[]> {
    void operator()(T* p) const noexcept { delete[] p; }
};
// --8<-- [end:default_delete]

template <class T, class D = default_delete<T>>
class unique_ptr {
public:
    using pointer = T*;
    using element_type = T;
    using deleter_type = D;

    // --8<-- [start:construct]
    constexpr unique_ptr() noexcept = default;
    constexpr unique_ptr(std::nullptr_t) noexcept {}
    explicit unique_ptr(T* p) noexcept : ptr_(p) {}
    unique_ptr(T* p, D d) noexcept : ptr_(p), del_(std::move(d)) {}

    ~unique_ptr() {
        if (ptr_) del_(ptr_);
    }
    // --8<-- [end:construct]

    // --8<-- [start:no_copy]
    unique_ptr(const unique_ptr&) = delete;
    unique_ptr& operator=(const unique_ptr&) = delete;
    // --8<-- [end:no_copy]

    // --8<-- [start:move]
    unique_ptr(unique_ptr&& other) noexcept
        : ptr_(other.release()), del_(std::move(other.del_)) {}

    unique_ptr& operator=(unique_ptr&& other) noexcept {
        reset(other.release());           // safe even for p = std::move(p)
        del_ = std::move(other.del_);
        return *this;
    }

    unique_ptr& operator=(std::nullptr_t) noexcept {
        reset();
        return *this;
    }
    // --8<-- [end:move]

    // --8<-- [start:convert]
    // unique_ptr<derived> → unique_ptr<base>
    template <class U, class E>
        requires std::is_convertible_v<U*, T*> && std::is_convertible_v<E, D>
    unique_ptr(unique_ptr<U, E>&& other) noexcept
        : ptr_(other.release()), del_(std::move(other.get_deleter())) {}
    // --8<-- [end:convert]

    // --8<-- [start:observers]
    T* get() const noexcept { return ptr_; }
    T& operator*() const noexcept { return *ptr_; }
    T* operator->() const noexcept { return ptr_; }
    explicit operator bool() const noexcept { return ptr_ != nullptr; }

    D& get_deleter() noexcept { return del_; }
    const D& get_deleter() const noexcept { return del_; }
    // --8<-- [end:observers]

    // --8<-- [start:modifiers]
    // Give up ownership without deleting: the caller is now responsible.
    [[nodiscard]] T* release() noexcept {
        return std::exchange(ptr_, nullptr);
    }

    // Delete the current object (if any) and own p instead.
    void reset(T* p = nullptr) noexcept {
        T* old = std::exchange(ptr_, p);  // 1. install the new pointer first,
        if (old) del_(old);               // 2. then delete the old object
    }

    void swap(unique_ptr& other) noexcept {
        using std::swap;
        swap(ptr_, other.ptr_);
        swap(del_, other.del_);
    }
    // --8<-- [end:modifiers]

    friend bool operator==(const unique_ptr& p, std::nullptr_t) noexcept { return !p; }

private:
    T* ptr_ = nullptr;
    [[no_unique_address]] D del_{};      // takes no space when D is empty
};

// --8<-- [start:array]
// unique_ptr<T[]>: same idea, but delete[] and operator[] instead of * and ->
template <class T, class D>
class unique_ptr<T[], D> {
public:
    constexpr unique_ptr() noexcept = default;
    explicit unique_ptr(T* p) noexcept : ptr_(p) {}
    unique_ptr(const unique_ptr&) = delete;
    unique_ptr& operator=(const unique_ptr&) = delete;
    unique_ptr(unique_ptr&& other) noexcept : ptr_(other.release()), del_(std::move(other.del_)) {}
    unique_ptr& operator=(unique_ptr&& other) noexcept {
        reset(other.release());
        del_ = std::move(other.del_);
        return *this;
    }
    ~unique_ptr() {
        if (ptr_) del_(ptr_);
    }

    T& operator[](std::size_t i) const noexcept { return ptr_[i]; }
    T* get() const noexcept { return ptr_; }
    explicit operator bool() const noexcept { return ptr_ != nullptr; }
    [[nodiscard]] T* release() noexcept { return std::exchange(ptr_, nullptr); }
    void reset(T* p = nullptr) noexcept {
        T* old = std::exchange(ptr_, p);
        if (old) del_(old);
    }

private:
    T* ptr_ = nullptr;
    [[no_unique_address]] D del_{};
};
// --8<-- [end:array]

// --8<-- [start:make_unique]
template <class T, class... Args>
    requires (!std::is_array_v<T>)
unique_ptr<T> make_unique(Args&&... args) {
    return unique_ptr<T>(new T(std::forward<Args>(args)...));
}

template <class T>
    requires std::is_unbounded_array_v<T>
unique_ptr<T> make_unique(std::size_t n) {
    return unique_ptr<T>(new std::remove_extent_t<T>[n]());
}
// --8<-- [end:make_unique]

}  // namespace mini
