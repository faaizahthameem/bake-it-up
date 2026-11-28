/** Tiny DOM helpers — enough structure without a framework. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> & { class?: string; html?: string } = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function animate(node: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<void> {
  return node.animate(frames, { fill: 'forwards', ...opts }).finished.then(() => undefined, () => undefined);
}
