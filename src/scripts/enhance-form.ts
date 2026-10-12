import { track } from '@/lib/analytics';

// Progressive enhancement for forms marked [data-enhance]: submit with fetch,
// show the server's message inline, mark invalid fields. Without JS the form
// posts normally and the endpoint redirects back with a status.
interface ApiResult {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
}

export function enhanceForms(root: ParentNode = document): void {
  root.querySelectorAll<HTMLFormElement>('form[data-enhance]').forEach((form) => {
    const status = form.querySelector<HTMLElement>('[data-form-status]');
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');

    const clearErrors = () => {
      form
        .querySelectorAll('[aria-invalid="true"]')
        .forEach((el) => el.removeAttribute('aria-invalid'));
      form.querySelectorAll<HTMLElement>('[data-error-for]').forEach((el) => {
        el.textContent = '';
        el.hidden = true;
      });
    };

    form.addEventListener('submit', async (event) => {
      if (!form.checkValidity()) return; // let the browser show native messages
      event.preventDefault();
      clearErrors();
      submit?.setAttribute('aria-disabled', 'true');
      if (submit) submit.disabled = true;
      form.setAttribute('aria-busy', 'true');

      let result: ApiResult;
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { accept: 'application/json' },
        });
        result = (await res.json()) as ApiResult;
      } catch {
        result = {
          ok: false,
          message: 'Network error — please check your connection and try again.',
        };
      }

      form.removeAttribute('aria-busy');
      submit?.removeAttribute('aria-disabled');
      if (submit) submit.disabled = false;

      if (status) {
        status.textContent = result.message;
        status.dataset.tone = result.ok ? 'success' : 'error';
        status.hidden = false;
      }
      let firstInvalid: HTMLElement | null = null;
      for (const [name, message] of Object.entries(result.errors ?? {})) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLElement) {
          field.setAttribute('aria-invalid', 'true');
          firstInvalid ??= field;
        }
        const slot = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
        if (slot) {
          slot.textContent = message;
          slot.hidden = false;
        }
      }
      if (firstInvalid) firstInvalid.focus();
      else if (result.ok) {
        form.reset();
        if (form.dataset.successEvent === 'newsletter_signup')
          track({ event: 'newsletter_signup' });
      }
    });
  });
}
