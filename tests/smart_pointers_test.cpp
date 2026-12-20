// Tests for the from-scratch smart pointers in snippets/smart_pointers/.
//
//   c++ -std=c++20 -Isnippets/smart_pointers -fsanitize=address,undefined tests/smart_pointers_test.cpp
//   c++ -std=c++20 -Isnippets/smart_pointers -fsanitize=thread -DTHREADS_ONLY tests/smart_pointers_test.cpp
#include <cstdio>
#include <cstdlib>
#include <string>
#include <thread>
#include <type_traits>
#include <vector>

#include "shared_ptr.hpp"
#include "unique_ptr.hpp"

#define CHECK(cond)                                                              \
    do {                                                                         \
        if (!(cond)) {                                                           \
            std::fprintf(stderr, "%s:%d: CHECK failed: %s\n", __FILE__, __LINE__, \
                         #cond);                                                 \
            std::exit(1);                                                        \
        }                                                                        \
    } while (0)

static int alive = 0;   // number of live tracked objects

struct tracked {
    int value;
    explicit tracked(int v = 0) : value(v) { ++alive; }
    tracked(const tracked& o) : value(o.value) { ++alive; }
    virtual ~tracked() { --alive; }
};

struct derived : tracked {
    using tracked::tracked;
};

static int base_dtor_runs = 0, derived_dtor_runs = 0;
struct nv_base {                     // non-virtual destructor on purpose
    ~nv_base() { ++base_dtor_runs; }
};
struct nv_derived : nv_base {
    std::string payload = "heap allocated string that ASan would see leak";
    ~nv_derived() { ++derived_dtor_runs; }
};

static void test_unique_ptr() {
    using mini::unique_ptr;
    using mini::make_unique;

    static_assert(!std::is_copy_constructible_v<unique_ptr<int>>);
    static_assert(!std::is_copy_assignable_v<unique_ptr<int>>);
    static_assert(std::is_nothrow_move_constructible_v<unique_ptr<int>>);
    static_assert(sizeof(unique_ptr<int>) == sizeof(int*));

    {
        unique_ptr<tracked> empty;
        CHECK(!empty && empty.get() == nullptr && empty == nullptr);
    }
    {
        auto p = make_unique<tracked>(7);
        CHECK(alive == 1 && p && p->value == 7 && (*p).value == 7);
    }
    CHECK(alive == 0);

    {   // move construction and assignment transfer ownership
        auto a = make_unique<tracked>(1);
        unique_ptr<tracked> b = std::move(a);
        CHECK(!a && b && b->value == 1 && alive == 1);
        auto c = make_unique<tracked>(2);
        c = std::move(b);                   // c's old object (2) is destroyed
        CHECK(!b && c->value == 1 && alive == 1);
        auto& self = c;
        c = std::move(self);                // self-move keeps the object
        CHECK(c && c->value == 1 && alive == 1);
        c = nullptr;
        CHECK(!c && alive == 0);
    }

    {   // release and reset
        auto p = make_unique<tracked>(3);
        tracked* raw = p.release();
        CHECK(!p && alive == 1);
        delete raw;
        CHECK(alive == 0);
        p.reset(new tracked(4));
        p.reset(new tracked(5));
        CHECK(alive == 1 && p->value == 5);
        p.reset();
        CHECK(alive == 0);
    }

    {   // swap
        auto a = make_unique<tracked>(1), b = make_unique<tracked>(2);
        a.swap(b);
        CHECK(a->value == 2 && b->value == 1);
    }

    {   // reset installs the new pointer before running the deleter
        struct node;
        static unique_ptr<node>* watched = nullptr;
        static bool saw_new_pointer = false;
        struct node {
            ~node() { saw_new_pointer = (watched->get() == nullptr); }
        };
        unique_ptr<node> n(new node);
        watched = &n;
        n.reset();
        CHECK(saw_new_pointer);
    }

    {   // stateless custom deleter: still pointer sized
        static int closes = 0;
        auto closer = [](tracked* t) { ++closes; delete t; };
        {
            unique_ptr<tracked, decltype(closer)> p(new tracked(1), closer);
            static_assert(sizeof(p) == sizeof(tracked*));
        }
        CHECK(closes == 1 && alive == 0);
    }

    {   // function pointer deleter: one pointer bigger
        unique_ptr<std::FILE, int (*)(std::FILE*)> f(std::tmpfile(), &std::fclose);
        static_assert(sizeof(f) == 2 * sizeof(void*));
        CHECK(f);
        std::fputs("hello", f.get());
    }

    {   // derived → base
        unique_ptr<tracked> base = make_unique<derived>(9);
        CHECK(base->value == 9 && alive == 1);
    }
    CHECK(alive == 0);

    {   // arrays
        auto arr = make_unique<tracked[]>(3);
        CHECK(alive == 3 && arr[2].value == 0);
        arr[1].value = 42;
        auto moved = std::move(arr);
        CHECK(!arr && moved[1].value == 42);
    }
    CHECK(alive == 0);

    {   // containers of unique_ptr only move
        std::vector<unique_ptr<tracked>> v;
        for (int i = 0; i < 100; ++i) v.push_back(make_unique<tracked>(i));
        CHECK(alive == 100 && v[99]->value == 99);
    }
    CHECK(alive == 0);
}

static void test_shared_ptr() {
    using mini::make_shared;
    using mini::shared_ptr;

    {
        shared_ptr<tracked> empty;
        CHECK(!empty && empty.use_count() == 0 && empty == nullptr);
    }
    {
        shared_ptr<tracked> a(new tracked(1));
        CHECK(a.use_count() == 1);
        {
            shared_ptr<tracked> b = a;
            shared_ptr<tracked> c;
            c = b;
            CHECK(a.use_count() == 3 && a == c && alive == 1);
        }
        CHECK(a.use_count() == 1 && alive == 1);
        shared_ptr<tracked> d = std::move(a);
        CHECK(!a && d.use_count() == 1);
        auto& self = d;
        d = self;                           // self copy-assignment
        d = std::move(self);                // self move-assignment
        CHECK(d && d.use_count() == 1 && alive == 1);
    }
    CHECK(alive == 0);

    {   // assignment releases the old object
        auto a = make_shared<tracked>(1);
        auto b = make_shared<tracked>(2);
        CHECK(alive == 2);
        a = b;
        CHECK(alive == 1 && a->value == 2 && b.use_count() == 2);
        a.reset();
        b.reset(new tracked(3));
        CHECK(alive == 1 && b->value == 3);
    }
    CHECK(alive == 0);

    {   // the control block remembers the real type: no virtual destructor needed
        { shared_ptr<nv_base> p(new nv_derived); }
        CHECK(base_dtor_runs == 1 && derived_dtor_runs == 1);
        { shared_ptr<nv_base> p = make_shared<nv_derived>(); }
        CHECK(base_dtor_runs == 2 && derived_dtor_runs == 2);
    }

    {   // custom deleter
        static int deletes = 0;
        {
            shared_ptr<tracked> p(new tracked, [](tracked* t) { ++deletes; delete t; });
            auto q = p;
        }
        CHECK(deletes == 1 && alive == 0);
    }

    {   // conversions and aliasing
        shared_ptr<derived> d = make_shared<derived>(5);
        shared_ptr<tracked> t = d;
        CHECK(d.use_count() == 2 && t->value == 5);
        shared_ptr<int> member(t, &t->value);
        CHECK(*member == 5 && d.use_count() == 3);
        d.reset();
        t.reset();
        CHECK(alive == 1 && *member == 5);  // the alias keeps the object alive
    }
    CHECK(alive == 0);

    {   // unique_ptr → shared_ptr
        auto up = mini::make_unique<tracked>(8);
        shared_ptr<tracked> sp = std::move(up);
        CHECK(!up && sp->value == 8 && sp.use_count() == 1);
    }
    CHECK(alive == 0);

    {   // copies spread across a container
        std::vector<shared_ptr<tracked>> v(10, make_shared<tracked>(1));
        CHECK(v[0].use_count() == 10 && alive == 1);
        v.resize(3);
        CHECK(v[0].use_count() == 3);
    }
    CHECK(alive == 0);
}

static void test_weak_ptr() {
    using mini::make_shared;
    using mini::shared_ptr;
    using mini::weak_ptr;

    {
        weak_ptr<tracked> w;
        CHECK(w.expired() && !w.lock());
        {
            auto s = make_shared<tracked>(1);
            w = s;
            CHECK(!w.expired() && w.use_count() == 1);
            auto locked = w.lock();
            CHECK(locked && locked->value == 1 && s.use_count() == 2);
        }
        CHECK(w.expired() && !w.lock() && alive == 0);   // object gone, block kept by w
    }

    {   // bad_weak_ptr
        weak_ptr<tracked> w;
        bool threw = false;
        try {
            shared_ptr<tracked> s(w);
        } catch (const mini::bad_weak_ptr&) {
            threw = true;
        }
        CHECK(threw);
    }

    {   // a parent/child cycle broken with weak_ptr
        struct child_node;
        struct parent_node {
            shared_ptr<child_node> child;
            tracked t;
        };
        struct child_node {
            weak_ptr<parent_node> parent;
            tracked t;
        };
        {
            auto p = make_shared<parent_node>();
            p->child = make_shared<child_node>();
            p->child->parent = p;
            CHECK(alive == 2 && p->child->parent.lock() == p);
        }
        CHECK(alive == 0);
    }

    {   // enable_shared_from_this
        struct session : mini::enable_shared_from_this<session> {
            tracked t;
            shared_ptr<session> self() { return shared_from_this(); }
        };
        auto s = make_shared<session>();
        auto s2 = s->self();
        CHECK(s2 == s && s.use_count() == 2);
        shared_ptr<session> s3(new session);
        CHECK(s3->self().use_count() == 2);

        session on_stack;                    // not owned by any shared_ptr
        bool threw = false;
        try {
            (void)on_stack.self();
        } catch (const mini::bad_weak_ptr&) {
            threw = true;
        }
        CHECK(threw && on_stack.weak_from_this().expired());
    }
    CHECK(alive == 0);
}

static void test_threads() {
    using mini::make_shared;
    using mini::shared_ptr;
    using mini::weak_ptr;

    for (int round = 0; round < 50; ++round) {
        auto original = make_shared<tracked>(round);
        weak_ptr<tracked> watcher = original;
        std::vector<std::thread> threads;
        for (int t = 0; t < 4; ++t) {
            shared_ptr<tracked> mine = original;   // each thread gets its own copy
            threads.emplace_back([mine = std::move(mine), watcher, round] {
                for (int i = 0; i < 1000; ++i) {
                    shared_ptr<tracked> copy = mine;
                    CHECK(copy->value == round);
                    if (auto locked = watcher.lock()) CHECK(locked->value == round);
                }
            });
        }
        original.reset();
        for (auto& th : threads) th.join();
        CHECK(watcher.expired());
    }
    CHECK(alive == 0);
}

int main() {
#ifndef THREADS_ONLY
    test_unique_ptr();
    test_shared_ptr();
    test_weak_ptr();
#endif
    test_threads();
    std::puts("all smart pointer tests passed");
}
