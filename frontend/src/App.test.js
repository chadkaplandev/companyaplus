import { render, screen } from '@testing-library/react';
import App from './App';

// the app pings the backend on load to wake it up, so the test gives it a fake answer instead of calling out
beforeEach(() => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok' }) }));
});

test('shows the sign-in screen when nobody is logged in (FR-1)', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /company a\+/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
  expect(screen.queryByText(/roster update/i)).not.toBeInTheDocument();
});
