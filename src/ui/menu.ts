import "./menu.css";
import { MENU } from "../story/menu";

// The start menu, and the pause screen you get when you press Esc.
// The game should only run while `playing` is true.
export class Menu {
  playing = false;

  private root = document.getElementById("start")!;
  private started = false;

  constructor(private canvas: HTMLCanvasElement) {
    document.addEventListener("pointerlockchange", () => {
      this.playing = document.pointerLockElement === this.canvas;
      this.started ||= this.playing;
      this.render();
    });
    this.render();
  }

  private render() {
    document.body.classList.toggle("in-menu", !this.playing);
    this.root.style.display = this.playing ? "none" : "flex";
    if (this.playing) return;

    const make = (tag: string, className: string, text = "") => {
      const node = document.createElement(tag);
      node.className = className;
      node.textContent = text;
      return node;
    };

    const parts: HTMLElement[] = this.started
      ? [make("h1", "headline", MENU.paused)]
      : [
          make("div", "place", MENU.place),
          make("h1", "headline", MENU.headline),
          make("p", "description", MENU.description),
        ];

    const button = make("button", "", this.started ? MENU.resume : MENU.start);
    button.addEventListener("click", () => {
      // Chrome refuses this for a second or so right after Esc. Clicking again works.
      this.canvas.requestPointerLock()?.catch(() => {});
    });
    parts.push(button);

    const controls = make("div", "controls");
    for (const [key, action] of MENU.controls) {
      controls.append(make("span", "key", key), make("span", "action", action));
    }
    parts.push(controls);

    if (!this.started) parts.push(make("div", "footer", MENU.footer));

    this.root.replaceChildren(...parts);
  }
}
