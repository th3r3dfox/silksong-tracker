/** Opens and closes a menu with its button, and closes it with a click anywhere else. */
export function initDropdown(button: HTMLElement, menu: HTMLElement): void {
  button.addEventListener("click", () => {
    menu.classList.toggle("hidden");
  });

  document.addEventListener("click", (event) => {
    const { target } = event;
    if (
      target instanceof Node
      && !button.contains(target)
      && !menu.contains(target)
    ) {
      menu.classList.add("hidden");
    }
  });
}
