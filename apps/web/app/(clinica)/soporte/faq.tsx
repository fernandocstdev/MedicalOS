'use client';

import { ArrowRightIcon, ChevronDownIcon, SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchFaq, type FaqItem, type FaqTopic } from '@/lib/support';

/** Buscador y preguntas por tema. Se filtra al escribir, sin ir al servidor. */
export function Faq({ topics }: { topics: FaqTopic[] }) {
  const [query, setQuery] = useState('');
  const results = searchFaq(topics, query);
  const count = results.reduce((sum, { items }) => sum + items.length, 0);

  return (
    <>
      <div role="search" className="mb-8 flex h-10 max-w-2xl items-center gap-2 rounded-lg border border-transparent bg-muted/60 px-3 transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50 dark:bg-muted">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100}
          placeholder="Buscar en las preguntas" aria-label="Buscar en las preguntas frecuentes"
          className="h-full flex-1 border-0 bg-transparent px-0 focus-visible:ring-0 dark:bg-transparent" />
      </div>
      <p role="status" className="sr-only">{query.trim() && `${count} ${count === 1 ? 'pregunta' : 'preguntas'}`}</p>

      {results.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-4 py-12 text-center text-sm">
          <p className="text-muted-foreground wrap-anywhere">No encontramos preguntas para “{query.trim()}”. Prueba con otra palabra.</p>
          <Button type="button" variant="outline" onClick={() => setQuery('')}>Ver todas</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {results.map(({ title, items }) => (
            <section key={title} aria-label={title} className="grid gap-x-8 gap-y-1 lg:grid-cols-[13rem_minmax(0,1fr)]">
              <h2 className="text-base font-semibold lg:pt-3">{title}</h2>
              <div className="divide-y">
                {items.map((item) => <Question key={item.question} item={item} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function Question({ item: { question, answer, link } }: { item: FaqItem }) {
  return (
    <details className="group/question">
      <summary className="-mx-2 flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-2 py-3 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {question}
        <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open/question:rotate-180 motion-reduce:transition-none" strokeWidth={1.75} />
      </summary>
      <div className="flex max-w-prose flex-col items-start gap-3 pb-5 text-sm leading-relaxed text-muted-foreground">
        {answer.map((block, index) => typeof block === 'string' ? <p key={index}>{block}</p> : (
          <ol key={index} className="flex list-decimal flex-col gap-1.5 pl-5">
            {block.map((step) => <li key={step}>{step}</li>)}
          </ol>
        ))}
        {link && (
          <Link href={link.href} className="inline-flex items-center gap-1 rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {link.label} <ArrowRightIcon aria-hidden className="size-3.5" strokeWidth={1.75} />
          </Link>
        )}
      </div>
    </details>
  );
}
