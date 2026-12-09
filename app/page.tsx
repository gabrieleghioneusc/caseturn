import { Header } from "@/components/brand";
import { PastCases } from "@/components/past-cases";
import { StartCase } from "@/components/start-case";
import { INDUSTRIES } from "@/lib/case";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <>
      <Header />
      <main className="bg-dots min-h-[calc(100vh-56px)]">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-5 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:px-8 lg:py-24">
          <section>
            <h1 className="text-fade max-w-xl font-logo text-[40px] font-light leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
              Practice a case interview out loud.
            </h1>
            <StartCase industries={INDUSTRIES} />
          </section>

          <PastCases />
        </div>
      </main>
    </>
  );
}
