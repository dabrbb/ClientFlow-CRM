import { clientStatusValues } from '@/api/schema';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ClientStatus } from '@/lib/api/endpoints/clients';
import { CLIENT_STATUS_LABELS } from '@/lib/labels';

const ID = 'edit-client-status';

// The status of the edit form (a new client always starts as a lead, so the create form has none).
// Every status is offered: unlike a deal's stage, none of them is final.
export function ClientStatusField({
  value,
  disabled,
  onChange,
}: {
  value: ClientStatus;
  disabled: boolean;
  onChange: (status: ClientStatus) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={ID}>Status</Label>
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(next as ClientStatus)}
      >
        <SelectTrigger id={ID} className="w-full" aria-describedby={`${ID}-hint`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {clientStatusValues.map((status) => (
            <SelectItem key={status} value={status}>
              {CLIENT_STATUS_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p id={`${ID}-hint`} className="text-xs text-muted-foreground">
        A label only: deals, tasks and access do not depend on it.
      </p>
    </div>
  );
}
