export function createBackHandler({
  getOpenModals = () => [],
  closeModal = () => {},
  getCurrentPage = () => '',
  getDefaultPage = () => 'timetable',
  navigate = () => {},
  exitApp = async () => {},
} = {}) {
  return async function handleBack() {
    const openModals = getOpenModals();
    if (Array.isArray(openModals) && openModals.length > 0) {
      await closeModal(openModals[openModals.length - 1]);
      return 'closed-modal';
    }
    const currentPage = getCurrentPage();
    const defaultPage = getDefaultPage();
    if (currentPage && defaultPage && currentPage !== defaultPage) {
      await navigate(defaultPage);
      return 'to-default';
    }
    await exitApp();
    return 'exit';
  };
}
