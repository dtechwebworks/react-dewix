import { StrictMode, useState } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createStore } from "dewixjs";
import type { Store } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useStore } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("useStore", () => {
  it("reads initial state and re-renders on store updates", () => {
    const store = createStore({ count: 0, name: "DEWIX" });

    function Counter() {
      const state = useStore(store);
      return (
        <div>
          <span data-testid="count">{state.count}</span>
          <span data-testid="name">{state.name}</span>
          <button
            onClick={() => store.setState((prev) => ({ count: prev.count + 1 }))}
          >
            Increment
          </button>
        </div>
      );
    }

    render(<Counter />);
    expect(screen.getByTestId("count").textContent).toBe("0");
    expect(screen.getByTestId("name").textContent).toBe("DEWIX");

    fireEvent.click(screen.getByText("Increment"));
    expect(screen.getByTestId("count").textContent).toBe("1");

    act(() => {
      store.replaceState({ count: 10, name: "Core" });
    });
    expect(screen.getByTestId("count").textContent).toBe("10");
    expect(screen.getByTestId("name").textContent).toBe("Core");

    act(() => {
      store.reset();
    });
    expect(screen.getByTestId("count").textContent).toBe("0");
    expect(screen.getByTestId("name").textContent).toBe("DEWIX");
  });

  it("supports primitive selectors and avoids unnecessary re-renders on unrelated updates", () => {
    const store = createStore({ count: 0, unrelated: "initial" });
    const renderCount = vi.fn();

    function CountOnly() {
      renderCount();
      const count = useStore(store, (state) => state.count);
      return <span data-testid="count">{count}</span>;
    }

    render(<CountOnly />);
    expect(screen.getByTestId("count").textContent).toBe("0");
    expect(renderCount).toHaveBeenCalledTimes(1);

    act(() => {
      store.setState({ unrelated: "changed" });
    });
    expect(renderCount).toHaveBeenCalledTimes(1);

    act(() => {
      store.setState({ count: 2 });
    });
    expect(screen.getByTestId("count").textContent).toBe("2");
    expect(renderCount).toHaveBeenCalledTimes(2);
  });

  it("maintains snapshot stability for object selections and respects custom equalityFn", () => {
    const store = createStore({ a: 1, b: 2, unrelated: "x" });
    const renderSpy = vi.fn();
    const capturedRefs: Array<{ a: number; b: number }> = [];

    function PairViewer({ trigger }: { trigger: number }) {
      renderSpy(trigger);
      const pair = useStore(
        store,
        (state) => ({ a: state.a, b: state.b }),
        (prev, next) => prev.a === next.a && prev.b === next.b
      );
      capturedRefs.push(pair);
      return (
        <span data-testid="pair">
          {pair.a}:{pair.b}
        </span>
      );
    }

    const { rerender } = render(<PairViewer trigger={1} />);
    expect(screen.getByTestId("pair").textContent).toBe("1:2");
    expect(renderSpy).toHaveBeenCalledTimes(1);

    // Unrelated store update must not re-render when equalityFn reports equal
    act(() => {
      store.setState({ unrelated: "y" });
    });
    expect(renderSpy).toHaveBeenCalledTimes(1);

    // Parent re-render with inline selector still returns the same cached reference
    rerender(<PairViewer trigger={2} />);
    expect(renderSpy).toHaveBeenCalledTimes(2);
    expect(capturedRefs[1]).toBe(capturedRefs[0]);

    // Relevant change emits a new selected object and re-renders
    act(() => {
      store.setState({ a: 5 });
    });
    expect(renderSpy).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("pair").textContent).toBe("5:2");
    expect(capturedRefs[2]).not.toBe(capturedRefs[1]);
    expect(capturedRefs[2]).toEqual({ a: 5, b: 2 });
  });

  it("avoids re-renders for unchanged nested objects and avoids loops for derived object selectors", () => {
    const nestedStore = createStore({
      profile: { name: "Alice" },
      counter: 0
    });
    const profileRenderSpy = vi.fn();

    function ProfileCard() {
      profileRenderSpy();
      const profile = useStore(nestedStore, (s) => s.profile);
      return <span data-testid="profile">{profile.name}</span>;
    }

    function DerivedCard() {
      const derived = useStore(nestedStore, (s) => ({ counter: s.counter }));
      return <span data-testid="derived">{derived.counter}</span>;
    }

    render(
      <div>
        <ProfileCard />
        <DerivedCard />
      </div>
    );
    expect(screen.getByTestId("profile").textContent).toBe("Alice");
    expect(screen.getByTestId("derived").textContent).toBe("0");
    expect(profileRenderSpy).toHaveBeenCalledTimes(1);

    // Updating counter preserves profile reference via shallow store merge
    act(() => {
      nestedStore.setState({ counter: 1 });
    });
    expect(profileRenderSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("derived").textContent).toBe("1");

    // Updating profile triggers re-render
    act(() => {
      nestedStore.setState({ profile: { name: "Bob" } });
    });
    expect(profileRenderSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("profile").textContent).toBe("Bob");
  });

  it("handles inline selectors capturing changing component state and switching store props", () => {
    const storeA = createStore<Record<string, number>>({ alpha: 10, beta: 20 });
    const storeB = createStore<Record<string, number>>({ alpha: 100, beta: 200 });

    function DynamicSelector() {
      const [activeKey, setActiveKey] = useState<"alpha" | "beta">("alpha");
      const [activeStore, setActiveStore] = useState(storeA);
      const value = useStore(activeStore, (state) => state[activeKey]);

      return (
        <div>
          <span data-testid="val">{value}</span>
          <button onClick={() => setActiveKey("beta")}>Switch key</button>
          <button onClick={() => setActiveStore(storeB)}>Switch store</button>
        </div>
      );
    }

    render(<DynamicSelector />);
    expect(screen.getByTestId("val").textContent).toBe("10");

    fireEvent.click(screen.getByText("Switch key"));
    expect(screen.getByTestId("val").textContent).toBe("20");

    fireEvent.click(screen.getByText("Switch store"));
    expect(screen.getByTestId("val").textContent).toBe("200");

    act(() => {
      storeB.setState({ beta: 250 });
    });
    expect(screen.getByTestId("val").textContent).toBe("250");
  });

  it("supports multiple components subscribing to the same store independently", () => {
    const store = createStore({ count: 1, title: "Hello" });

    function CountBadge() {
      const count = useStore(store, (s) => s.count);
      return <span data-testid="badge">{count}</span>;
    }

    function TitleLabel() {
      const title = useStore(store, (s) => s.title);
      return <span data-testid="title">{title}</span>;
    }

    function Wrapper({ showBadge }: { showBadge: boolean }) {
      return (
        <div>
          {showBadge && <CountBadge />}
          <TitleLabel />
        </div>
      );
    }

    const { rerender } = render(<Wrapper showBadge={true} />);
    expect(screen.getByTestId("badge").textContent).toBe("1");
    expect(screen.getByTestId("title").textContent).toBe("Hello");

    act(() => {
      store.setState({ count: 9, title: "Updated" });
    });
    expect(screen.getByTestId("badge").textContent).toBe("9");
    expect(screen.getByTestId("title").textContent).toBe("Updated");

    // Unmounting one subscriber leaves the other working
    rerender(<Wrapper showBadge={false} />);
    expect(screen.queryByTestId("badge")).toBeNull();

    act(() => {
      store.setState({ title: "Still Active" });
    });
    expect(screen.getByTestId("title").textContent).toBe("Still Active");
  });

  it("works reliably inside React StrictMode", () => {
    const store = createStore({ count: 0 });
    const destroySpy = vi.spyOn(store, "destroy");

    function StrictCounter() {
      const count = useStore(store, (s) => s.count);
      return <span data-testid="strict-count">{count}</span>;
    }

    const { unmount } = render(
      <StrictMode>
        <StrictCounter />
      </StrictMode>
    );

    expect(screen.getByTestId("strict-count").textContent).toBe("0");

    act(() => {
      store.setState({ count: 7 });
    });
    expect(screen.getByTestId("strict-count").textContent).toBe("7");
    expect(destroySpy).not.toHaveBeenCalled();

    unmount();
    expect(destroySpy).not.toHaveBeenCalled();
  });

  it("renders server snapshots cleanly with renderToString for SSR", () => {
    const store = createStore({ count: 42, user: { name: "Alice" } });

    function ServerApp() {
      const count = useStore(store, (s) => s.count);
      const user = useStore(
        store,
        (s) => ({ display: s.user.name }),
        (a, b) => a.display === b.display
      );
      return (
        <div>
          {user.display}:{count}
        </div>
      );
    }

    const html = renderToString(<ServerApp />);
    expect(html).toContain("Alice");
    expect(html).toContain("42");
  });

  it("validates store, selector, and equalityFn arguments", () => {
    const store = createStore({ count: 0 });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function InvalidStore() {
      useStore(null as unknown as Store<{ count: number }>);
      return null;
    }

    function InvalidSelector() {
      useStore(store, "bad" as unknown as (s: { count: number }) => number);
      return null;
    }

    function InvalidEquality() {
      useStore(
        store,
        (s) => s.count,
        "bad" as unknown as (a: number, b: number) => boolean
      );
      return null;
    }

    try {
      expect(() => render(<InvalidStore />)).toThrow(TypeError);
      expect(() => render(<InvalidSelector />)).toThrow(TypeError);
      expect(() => render(<InvalidEquality />)).toThrow(TypeError);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
