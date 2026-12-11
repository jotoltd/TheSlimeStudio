import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="text-center max-w-md">
        <div className="text-6xl mb-4">🫠</div>
        <h1 className="font-display text-3xl text-ink mb-3">This page slipped away</h1>
        <p className="text-ink-soft mb-8 leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or may have moved. Let&apos;s get you back to the slime.
        </p>
        <div className="flex gap-3 justify-center flex-wrap">
          <Link href="/" className="btn-primary">
            Back to Home
          </Link>
          <Link href="/booking" className="btn-secondary">
            Book a Session
          </Link>
        </div>
      </div>
    </div>
  );
}
