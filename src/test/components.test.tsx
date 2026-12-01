import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Choice, Scripture, TextField, Wordmark } from '../components';
import { greetingFor } from '../lib/greeting';

describe('Wordmark', () => {
  it('reads "Scepter." with the period styled separately', () => {
    render(<Wordmark asLink={false} />);
    const dot = screen.getByText('.');
    expect(dot).toHaveClass('wordmark__dot');
    expect(dot.parentElement).toHaveTextContent('Scepter.');
  });

  it('links home with an accessible name', () => {
    render(
      <MemoryRouter>
        <Wordmark />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Scepter, home' })).toHaveAttribute('href', '/');
  });
});

describe('Choice', () => {
  function Harness() {
    const [on, setOn] = useState(false);
    return <Choice label="Exhaustion" selected={on} onToggle={() => setOn(!on)} />;
  }

  it('is a real toggle button that announces its state', async () => {
    render(<Harness />);
    const btn = screen.getByRole('button', { name: 'Exhaustion' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Scripture', () => {
  it('shows the reference beneath the text', () => {
    render(<Scripture text="Verse text" reference="Book 1:1" />);
    const fig = screen.getByRole('figure');
    expect(fig.querySelector('blockquote')).toHaveTextContent('Verse text');
    expect(fig.querySelector('figcaption')).toHaveTextContent('Book 1:1');
  });
});

describe('TextField', () => {
  it('connects its label and hint', () => {
    render(<TextField label="Your first name" hint="Just your first name." />);
    const input = screen.getByLabelText('Your first name');
    expect(input).toHaveAccessibleDescription('Just your first name.');
  });

  it('renders a textarea when multiline', () => {
    render(<TextField multiline label="Notes" />);
    expect(screen.getByLabelText('Notes').tagName).toBe('TEXTAREA');
  });
});

describe('greetingFor', () => {
  it.each([
    [6, 'Good morning'],
    [13, 'Good afternoon'],
    [22, 'Good evening'],
    [2, 'Good evening'],
  ])('at %i:00 says %s', (hour, expected) => {
    expect(greetingFor(new Date(2026, 0, 1, hour))).toBe(expected);
  });
});
