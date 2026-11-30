import Link from "next/link";
import FlockFrame from "@/components/FlockFrame";

export default function NotFound() {
  return (
    <main id="main" className="home">
      <FlockFrame spec={{ kind: "text", text: "lost" }} className="homeField" />
      <h1 className="homeLine">That page doesn&rsquo;t exist, or it moved.</h1>
      <p className="lostBack">
        <Link href="/" data-guide>
          Back home
        </Link>
      </p>
    </main>
  );
}
