import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';

// Standalone (no sidebar): the router renders it for any path that matches no route.
export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page not found · ClientFlow CRM';
  }, []);

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <p className="text-sm font-medium text-muted-foreground">404</p>
          <h1 className="text-base leading-snug font-medium">Page not found</h1>
          <CardDescription>
            The page you are looking for does not exist or has moved.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Button asChild>
            <Link to="/dashboard">Back to Dashboard</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
