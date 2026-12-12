export function createBackHandler({
  getOpenModals = () => [],
  closeModal = () => {},
  getCurrentPage = () => '',
  getDefaultPage = () => 'timetable',
  navigate = () => {},
  exitApp = async () => {},
  dismissTransient = async () => false,
  navigateBack = async () => false,
} = {}) {
  let pending = false;
  return async function handleBack() {
    if (pending) return 'pending';
    pending = true;
    try {
    if (await dismissTransient()) return 'dismissed';
    const openModals = getOpenModals();
    if (Array.isArray(openModals) && openModals.length > 0) {
      await closeModal(openModals[openModals.length - 1]);
      return 'closed-modal';
    }
    if (await navigateBack()) return 'back';
    const currentPage = getCurrentPage();
    const defaultPage = getDefaultPage();
    if (currentPage && defaultPage && currentPage !== defaultPage) {
      await navigate(defaultPage);
      return 'to-default';
    }
    await exitApp();
    return 'exit';
    } finally { pending = false; }
  };
}
