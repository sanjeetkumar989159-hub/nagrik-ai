import '@testing-library/jest-dom';

// Clear browser storages cleanly between tests
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
