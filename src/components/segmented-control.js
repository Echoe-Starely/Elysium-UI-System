export const createSegmented = () => class Segmented extends HTMLElement {
    static observedAttributes = ['value', 'disabled'];
    get options() { return [...this.querySelectorAll(':scope > button[value]')]; }
    get value() { return this.getAttribute('value') ?? ''; }
    // Controlled updates must also work while user interaction is disabled.
    set value(value) { this.setAttribute('value', String(value)); }
    connectedCallback() {
      this.setAttribute('role', 'radiogroup');
      this.abort?.abort(); this.abort = new AbortController();
      this.addEventListener('click', event => {
        const target = event.target.closest('button[value]');
        if (!this.options.includes(target) || target.disabled || this.hasAttribute('disabled')) return;
        const source = event.detail === 0 ? 'keyboard' : 'pointer';
        const available = this.options.filter(option => !option.disabled);
        const next = this.hasAttribute('toggle-on-selected') && source === 'pointer' && target.value === this.value && available.length === 2
          ? available.find(option => option !== target) : target;
        this.select(next.value, { emit: true, source });
      }, { signal: this.abort.signal });
      this.addEventListener('keydown', event => {
        if (this.hasAttribute('disabled')) return;
        const available = this.options.filter(option => !option.disabled);
        const index = available.indexOf(event.target);
        if (index < 0 || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? available[0] : event.key === 'End' ? available.at(-1)
          : available[(index + (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1) + available.length) % available.length];
        this.select(next.value, { emit: true, source: 'keyboard' }); next.focus();
      }, { signal: this.abort.signal });
      this.observer?.disconnect();
      this.observer = new MutationObserver(() => this.sync());
      this.observer.observe(this, { childList: true, attributes: true, subtree: true, attributeFilter: ['disabled'] });
      this.sync();
    }
    disconnectedCallback() { this.abort?.abort(); this.observer?.disconnect(); }
    attributeChangedCallback() { if (this.isConnected) this.sync(); }
    sync() {
      const options = this.options; const disabled = this.hasAttribute('disabled');
      // Frameworks can assign the controlled value before inserting options.
      // Preserve that intent until the child observer can synchronize them.
      if (!options.length) return;
      const current = options.find(option => option.value === this.value && !option.disabled) ?? options.find(option => !option.disabled);
      this.setAttribute('aria-disabled', String(disabled));
      for (const option of options) {
        option.type = 'button'; option.setAttribute('role', 'radio');
        option.setAttribute('aria-checked', String(option === current));
        option.tabIndex = option === current && !disabled ? 0 : -1;
      }
      // Repair a removed or disabled selection silently; no user event is fabricated.
      if (current && this.value !== current.value) this.setAttribute('value', current.value);
      if (!current && this.value) this.removeAttribute('value');
    }
    select(value, { emit = false, source = 'programmatic' } = {}) {
      const option = this.options.find(item => item.value === value && !item.disabled);
      if (!option && !emit && !this.options.length) { this.setAttribute('value', value); return; }
      if (!option || this.hasAttribute('disabled')) return;
      const previousValue = this.value;
      this.setAttribute('data-eu-input', source);
      this.setAttribute('value', value); this.sync();
      if (emit && value !== previousValue) this.dispatchEvent(new CustomEvent('eu-change', { bubbles: true, composed: true, detail: { value, previousValue, source } }));
    }
  };
