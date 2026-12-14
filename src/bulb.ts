import './bulb.css';
import icon from './assets/bulb.svg?raw';

export const bulbButton = document.querySelector<HTMLButtonElement>('#pet-bulb')!;
bulbButton.innerHTML = icon;

export function setBulbAvailable(available: boolean): void {
  bulbButton.disabled = !available;
  bulbButton.hidden = !available;
  if (!available) bulbButton.setAttribute('aria-pressed', 'false');
}
