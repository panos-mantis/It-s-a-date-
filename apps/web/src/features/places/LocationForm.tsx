import { zodResolver } from '@hookform/resolvers/zod';
import { geocodeQuerySchema, type GeocodeDTO } from '@itsadate/shared';
import { MapPinOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormError, Button, Input } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { applyServerErrors } from '../../lib/form-errors';
import { useGeocode } from './api';
import { FocusHeading, MessagePanel, PanelCard } from './panel-parts';

type Values = z.input<typeof geocodeQuerySchema>;
type Parsed = z.output<typeof geocodeQuerySchema>;

function messageFor(issue: { path?: PropertyKey[]; input?: unknown }): string | undefined {
  if (issue.path?.[0] !== 'q') return undefined;
  return issue.input === undefined || issue.input === '' || issue.input === null
    ? 'Enter a city or postcode.'
    : 'Enter at least 2 characters.';
}

/**
 * The city or postcode form. `denied` is the blocked-location variant, with its own heading, body
 * and hint; otherwise it's the plain "Search by city or postcode" form.
 */
export function LocationForm({
  denied,
  onFound,
}: {
  denied: boolean;
  onFound: (place: GeocodeDTO, text: string) => void;
}) {
  const geocode = useGeocode();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, Parsed>({
    resolver: zodResolver(geocodeQuerySchema, { error: messageFor, reportInput: true }),
    defaultValues: { q: '' },
  });
  const busy = isSubmitting || geocode.isPending;

  const onSubmit = async ({ q }: Parsed) => {
    try {
      onFound(await geocode.mutateAsync(q), q);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError(
          'q',
          {
            type: 'server',
            message: `We couldn't find "${q}". Check the spelling or try a postcode.`,
          },
          { shouldFocus: true },
        );
        return;
      }
      applyServerErrors(err, setError, ['q']);
    }
  };

  const form = (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      aria-busy={busy}
      className="group flex w-full max-w-[480px] flex-wrap items-start gap-3"
    >
      <div className="w-full">
        <FormError message={errors.root?.server?.message} />
      </div>
      <div className="min-w-[220px] flex-1">
        <Input
          label="City or postcode"
          type="text"
          autoComplete="off"
          placeholder="For example 94110 or Oakland"
          readOnly={busy}
          error={errors.q?.message}
          {...register('q')}
        />
      </div>
      <Button type="submit" busy={busy} className="mt-[26px]">
        Search
      </Button>
    </form>
  );

  if (!denied) {
    return (
      <PanelCard aria-labelledby="places-form-title">
        <div className="flex flex-col items-start gap-4">
          <FocusHeading id="places-form-title">Search by city or postcode</FocusHeading>
          {form}
        </div>
      </PanelCard>
    );
  }

  return (
    <MessagePanel
      icon={MapPinOff}
      headingId="places-form-title"
      heading="We can't see your location"
    >
      <p className="max-w-[52ch] text-muted">
        Location is blocked for this site in your browser, so we can&apos;t search around you. Type
        a city or postcode and we&apos;ll look there instead.
      </p>
      {form}
      <p className="text-xs text-muted">
        To use your location next time, allow it in your browser&apos;s site settings.
      </p>
    </MessagePanel>
  );
}
