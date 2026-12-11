import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../../test/axe';
import { StarRating, StarRatingInput } from './StarRating';

describe('StarRating', () => {
  it('reads out the average and count', () => {
    render(<StarRating value={4.6} count={128} />);
    expect(screen.getByText('Rated 4.6 out of 5 from 128 ratings')).toBeInTheDocument();
    expect(screen.getByText('4.6')).toBeInTheDocument();
    expect(screen.getByText('(128)')).toBeInTheDocument();
  });

  it('uses the singular for one rating', () => {
    render(<StarRating value={5} count={1} />);
    expect(screen.getByText('Rated 5.0 out of 5 from 1 rating')).toBeInTheDocument();
  });

  it('card format reads 4.7 (89)', () => {
    const { container } = render(<StarRating value={4.7} count={89} format="card" />);
    expect(container).toHaveTextContent('4.7 (89)');
  });

  it('card format renders nothing with no ratings', () => {
    const { container } = render(<StarRating value={0} count={0} format="card" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('detail format reads 4.7 · 89 ratings', () => {
    render(<StarRating value={4.7} count={89} format="detail" />);
    expect(screen.getByText('4.7 · 89 ratings')).toBeInTheDocument();
  });

  it('detail format, no ratings', () => {
    render(<StarRating value={0} count={0} format="detail" />);
    expect(screen.getByText('No ratings yet. Be the first.')).toBeInTheDocument();
  });

  it.each(['card', 'detail'] as const)(
    '%s format draws a coral star with a coral-ink edge',
    (format) => {
      const { container } = render(<StarRating value={4.7} count={89} format={format} />);
      const star = container.querySelector('svg');
      expect(star).toHaveClass('fill-accent', 'text-accent-ink');
      expect(star).not.toHaveClass('fill-fg');
      expect(star).not.toHaveClass('text-fg');
    },
  );

  describe('StarRatingInput', () => {
    const props = { legend: 'Rate this idea', note: 'Pick a star to rate it.' };

    it('a click commits once with that value', async () => {
      const onCommit = vi.fn();
      render(<StarRatingInput value={null} onCommit={onCommit} {...props} />);
      await userEvent.setup().click(screen.getByLabelText('4 stars'));
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(4);
    });

    it('arrow keys from 1 to 5 commit nothing, then Enter commits 5 once', async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup();
      render(<StarRatingInput value={null} onCommit={onCommit} {...props} />);
      screen.getByLabelText('1 star').focus();
      await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
      expect(screen.getByLabelText('5 stars')).toBeChecked();
      expect(onCommit).not.toHaveBeenCalled();
      await user.keyboard('{Enter}');
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(5);
    });

    it('Space commits the shown value', async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup();
      render(<StarRatingInput value={2} onCommit={onCommit} {...props} />);
      screen.getByLabelText('2 stars').focus();
      await user.keyboard('{ArrowRight}');
      await user.keyboard(' ');
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(3);
    });

    it('Tab out after arrowing commits the shown value once', async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup();
      render(
        <>
          <StarRatingInput value={2} onCommit={onCommit} {...props} />
          <button type="button">After</button>
        </>,
      );
      screen.getByLabelText('2 stars').focus();
      await user.keyboard('{ArrowRight}{ArrowRight}');
      expect(onCommit).not.toHaveBeenCalled();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(4);
    });

    it('Tab out without a change commits nothing', async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup();
      render(
        <>
          <StarRatingInput value={2} onCommit={onCommit} {...props} />
          <button type="button">After</button>
        </>,
      );
      screen.getByLabelText('2 stars').focus();
      await user.tab();
      expect(onCommit).not.toHaveBeenCalled();
    });

    it('arrowing back to the saved value and leaving commits nothing', async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup();
      render(
        <>
          <StarRatingInput value={2} onCommit={onCommit} {...props} />
          <button type="button">After</button>
        </>,
      );
      screen.getByLabelText('2 stars').focus();
      await user.keyboard('{ArrowRight}{ArrowLeft}');
      await user.tab();
      expect(onCommit).not.toHaveBeenCalled();
    });

    it('while busy the stars stay focusable and keep the pending value', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<StarRatingInput value={null} onCommit={() => {}} {...props} />);
      await user.click(screen.getByLabelText('3 stars'));
      rerender(<StarRatingInput value={null} busy onCommit={() => {}} {...props} />);
      for (const star of screen.getAllByRole('radio')) expect(star).toBeEnabled();
      expect(screen.getByLabelText('3 stars')).toBeChecked();
      screen.getByLabelText('3 stars').focus();
      expect(screen.getByLabelText('3 stars')).toHaveFocus();
    });

    it('after a hover and click, a failed save paints the old stars again', async () => {
      const user = userEvent.setup();
      const { container, rerender } = render(
        <StarRatingInput value={2} onCommit={() => {}} {...props} />,
      );
      await user.click(screen.getByLabelText('5 stars'));
      rerender(<StarRatingInput value={2} busy onCommit={() => {}} {...props} />);
      rerender(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      const filled = [...container.querySelectorAll('svg')].map((s) =>
        s.classList.contains('fill-accent'),
      );
      expect(filled).toEqual([true, true, false, false, false]);
    });

    it('Enter on a button in the note still activates it', async () => {
      const onCommit = vi.fn();
      const onClick = vi.fn();
      const user = userEvent.setup();
      render(
        <StarRatingInput
          value={2}
          onCommit={onCommit}
          legend="Your rating"
          note={<button onClick={onClick}>Remove rating</button>}
        />,
      );
      screen.getByRole('button', { name: 'Remove rating' }).focus();
      await user.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onCommit).not.toHaveBeenCalled();
    });

    it('shows the old value again once a save fails', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      await user.click(screen.getByLabelText('5 stars'));
      expect(screen.getByLabelText('5 stars')).toBeChecked();
      rerender(<StarRatingInput value={2} busy onCommit={() => {}} {...props} />);
      rerender(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      expect(screen.getByLabelText('2 stars')).toBeChecked();
    });

    it('a new resetKey shows the old value again, even without a busy render in between', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      await user.click(screen.getByLabelText('5 stars'));
      expect(screen.getByLabelText('5 stars')).toBeChecked();
      rerender(<StarRatingInput value={2} resetKey={1} onCommit={() => {}} {...props} />);
      expect(screen.getByLabelText('2 stars')).toBeChecked();
    });

    it('a reset keeps focus on the star', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      await user.click(screen.getByLabelText('5 stars'));
      expect(screen.getByLabelText('5 stars')).toHaveFocus();
      rerender(<StarRatingInput value={2} resetKey={1} onCommit={() => {}} {...props} />);
      expect(screen.getByLabelText('5 stars')).toHaveFocus();
    });

    it('filled stars are coral with a coral-ink edge, empty stars text-muted', () => {
      const { container } = render(<StarRatingInput value={2} onCommit={() => {}} {...props} />);
      const stars = container.querySelectorAll('svg');
      expect(stars).toHaveLength(5);
      expect(stars[0]).toHaveClass('fill-accent', 'text-accent-ink');
      expect(stars[0]).not.toHaveClass('fill-fg');
      expect(stars[4]).not.toHaveClass('fill-accent');
      expect(stars[4]).toHaveClass('text-muted');
      expect(stars[4]).not.toHaveClass('text-border');
    });

    it('names the group by its legend and describes it with the note', () => {
      render(<StarRatingInput value={null} onCommit={() => {}} {...props} />);
      const group = screen.getByRole('group', { name: 'Rate this idea' });
      expect(group).toHaveAccessibleDescription('Pick a star to rate it.');
    });
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <div>
        <StarRating value={4.6} count={128} />
        <StarRating value={0} count={0} format="detail" />
        <StarRatingInput
          value={2}
          onCommit={() => {}}
          legend="Your rating"
          note="Pick a star to change it."
        />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});
