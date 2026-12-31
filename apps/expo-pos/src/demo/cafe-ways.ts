// Alle Einstellungsbereiche einer Anmeldung zusammen, damit Navigation und Rückfragen ihren Stand kennen.
import { Missing, type SettingsLink } from './cafe-protocol';
import { groupsArea, type GroupDraft } from './cafe-groups';
import { peopleArea, type PersonDraft } from './cafe-people';
import { stockArea, type StockDraft } from './cafe-stock';
import { planArea, type PlanDraft } from './cafe-table-plan';
import { detailsArea, venueArea, type DetailsDraft, type VenueDraft } from './cafe-venue';
import { WayClient } from './cafe-way';

/** Ohne Verwaltungswege, etwa am gemeinsamen Gerät: Kein Bereich ist bekannt. */
const nothing = async (): Promise<never> => { throw new Missing('Nicht verfügbar.'); };
const absent: SettingsLink = { read: nothing, write: nothing, pending: () => null };

export class Ways {
  venue: WayClient<'betrieb', VenueDraft>;
  details: WayClient<'angaben', DetailsDraft>;
  plan: WayClient<'tische', PlanDraft>;
  people: WayClient<'mitarbeiter', PersonDraft>;
  groups: WayClient<'kategorien', GroupDraft>;
  stock: WayClient<'lager', StockDraft>;
  private stamp = 0;

  constructor(link: SettingsLink = absent, id: () => string) {
    this.venue = new WayClient(venueArea, link, id);
    this.details = new WayClient(detailsArea, link, id);
    this.plan = new WayClient(planArea, link, id);
    this.people = new WayClient(peopleArea, link, id);
    this.groups = new WayClient(groupsArea, link, id);
    this.stock = new WayClient(stockArea, link, id);
  }
  get all() { return [this.venue, this.details, this.plan, this.people, this.groups, this.stock]; }
  subscribe = (fn: () => void) => {
    const ends = this.all.map(client => client.subscribe(() => { this.stamp++; fn(); }));
    return () => { ends.forEach(end => end()); };
  };
  getSnapshot = () => this.stamp;
  get saving() { return this.all.some(client => client.getSnapshot().saving); }
  get unsaved() { return this.all.some(client => client.unsaved); }
  close() { this.all.forEach(client => client.close()); }
}
