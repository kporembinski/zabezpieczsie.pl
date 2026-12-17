import { component$, useContext } from '@builder.io/qwik';
import { type DocumentHead } from "@builder.io/qwik-city";

import Hero from "~/components/furniture/hero";
import SectionLinkGrid from "~/components/psc/section-link-grid";
import Progress from "~/components/psc/progress";

import { ChecklistContext } from '~/store/checklist-context';

export default component$(() => { 
  const checklists = useContext(ChecklistContext);

  return (
    <>
      <Hero />
      <Progress />
      <SectionLinkGrid sections={checklists.value} />
    </>
  );
});

export const head: DocumentHead = {
  title: "ZabezpieczSie.pl – checklista bezpieczeństwa cyfrowego",
  meta: [
    {
      name: "description",
      content: "Interaktywna checklista bezpieczeństwa cyfrowego — odhaczaj punkty, śledź postęp, chroń swoją prywatność.",
    },
  ],
};
