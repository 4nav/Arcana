export class Keyboard {
  private keys = new Set<string>();
  private hooks: {
    reset: () => void;
    cancel: () => void;
    next: () => void;
  };

  constructor(hooks: {
    reset: () => void;
    cancel: () => void;
    next: () => void;
  }) {
    this.hooks = hooks;
  }

  start() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.keys.clear();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();

    if (k.startsWith("arrow")) e.preventDefault();

    if (k === "r" && !this.keys.has("r")) this.hooks.reset();
    if (k === "n" && !this.keys.has("n")) this.hooks.next();
    if (k === "escape") this.hooks.cancel();

    this.keys.add(k);
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());

  get movement() {
    return {
      dx:
        (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
        (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0),

      dy:
        (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) -
        (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0),
    };
  }
}
