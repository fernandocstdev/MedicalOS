'use client';

import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { searchFaq, type FaqItem, type FaqTopic } from '@/lib/support';

/** Buscador y preguntas por tema. Se filtra al escribir, sin ir al servidor. */
export function Faq({ topics }: { topics: FaqTopic[] }) {
  const [query, setQuery] = useState('');
  const results = searchFaq(topics, query);
  const count = results.reduce((sum, { items }) => sum + items.length, 0);

  return (
    <>
      <div role="search" className="flex h-9.5 items-center gap-2.5 rounded-lg bg-muted px-3 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring pointer-coarse:h-11">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100}
          placeholder="Buscar en las preguntas" aria-label="Buscar en las preguntas" autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ellipsis outline-none placeholder:text-muted-foreground md:text-sm" />
      </div>
      <p role="status" className="sr-only">{query.trim() && `${count} ${count === 1 ? 'pregunta' : 'preguntas'}`}</p>

      {results.length === 0 && (
        <p className="text-muted-foreground">
          No encontramos preguntas con esas palabras. Prueba con otra o{' '}
          <button type="button" onClick={() => setQuery('')} className="link cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">ve todas</button>.
        </p>
      )}
      {results.map(({ title, items }) => (
        <section key={title}>
          <h2 className="mb-1 font-semibold">{title}</h2>
          {items.map((item) => <Question key={item.question} item={item} />)}
        </section>
      ))}
    </>
  );
}

/** Se abre una a la vez: comparten `name`. */
function Question({ item: { question, answer, link } }: { item: FaqItem }) {
  return (
    <details name="preguntas" className="group/question border-b">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {question}
        <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open/question:rotate-180 motion-reduce:transition-none" strokeWidth={1.75} />
      </summary>
      <div className="flex max-w-prose flex-col items-start gap-2.5 pr-8 pb-4 leading-relaxed text-muted-foreground">
        {answer.map((block, index) => typeof block === 'string' ? <p key={index}>{block}</p> : (
          <ol key={index} className="flex list-decimal flex-col gap-1 pl-5">
            {block.map((step) => <li key={step}>{step}</li>)}
          </ol>
        ))}
        {link && <Link href={link.href} className="link rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">{link.label}</Link>}
      </div>
    </details>
  );
}
