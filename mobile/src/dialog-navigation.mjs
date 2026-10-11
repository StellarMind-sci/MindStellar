/** DOM adapter for Android back. A vetoed cancel still consumes the back press. */
export function createDialogNavigation({ document, window }) {
  let sequence = 0;

  function getOpenModals() {
    const modals = [...document.querySelectorAll('.modal-backdrop.open')]
      .filter(element => element.localName !== 'dialog')
      .map(element => element.id)
      .filter(Boolean);
    if (document.getElementById('skill-drawer')?.classList.contains('open')) {
      modals.push('skill-drawer');
    }

    const dialogs = [...document.querySelectorAll('dialog[open]')];
    // Modal top-layer order may differ from DOM order when a dialog is reopened.
    // Native showModal() moves focus into the topmost dialog; otherwise use DOM order.
    const focused = document.activeElement?.closest('dialog[open]');
    if (focused && dialogs.includes(focused)) {
      dialogs.splice(dialogs.indexOf(focused), 1);
      dialogs.push(focused);
    }
    for (const dialog of dialogs) {
      if (!dialog.id) {
        let id;
        do { id = `native-dialog-${++sequence}`; } while (document.getElementById(id));
        dialog.id = id;
      }
      modals.push(dialog.id);
    }
    return modals;
  }

  function closeModal(id) {
    const element = document.getElementById(id);
    if (element?.localName === 'dialog') {
      if (!element.open) return;
      const cancel = new window.Event('cancel', { cancelable: true });
      if (!element.dispatchEvent(cancel)) return;
      // A dialog's cancel listener may have already closed it and cleaned drafts.
      if (!element.open) return;
      if (id === 'timetable-v2-drawer') window.closeTimetableSettings?.();
      if (element.open) element.close();
      return;
    }
    if (id === 'skill-drawer') window.closeSkillDrawer?.();
    else window.closeModal?.(id);
  }

  return { getOpenModals, closeModal };
}
