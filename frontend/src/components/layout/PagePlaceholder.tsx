import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getNavItem, type NavPath } from '@/components/layout/nav-items';

// Stand-in body of a section that has no functionality yet. The page title is the topbar's job.
export function PagePlaceholder({ to }: { to: NavPath }) {
  const { icon: Icon, description } = getNavItem(to);

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <CardTitle>Coming soon</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}
