/**
 * Department registry — stable IDs and initial role labels from brief section 3.
 * Do NOT seed personal data or matriculation numbers. SG/DSG may adjust
 * reporting lines later via /settings. Secretariat is separate from the eight
 * contributing departments.
 */

export type DepartmentId = "ACD" | "FIN" | "MKT" | "LOG" | "COM" | "CONF" | "PR" | "MED" | "SEC";

export interface DepartmentRegistry {
  id: DepartmentId;
  name: string;
  leadRole: string;
  parent: DepartmentId | null;
  /** The eight departments contribute to the conference rollup. SEC is separate leadership. */
  contributesToRollup: boolean;
}

export const DEPARTMENTS: ReadonlyArray<DepartmentRegistry> = [
  { id: "ACD",  name: "Academics",          leadRole: "USG of Academics",            parent: "SEC", contributesToRollup: true },
  { id: "FIN",  name: "Finance",            leadRole: "USG of Finance",              parent: "SEC", contributesToRollup: true },
  { id: "MKT",  name: "Marketing",          leadRole: "USG of Marketing",            parent: "SEC", contributesToRollup: true },
  { id: "LOG",  name: "Logistics",          leadRole: "USG of Logistics",            parent: "SEC", contributesToRollup: true },
  { id: "COM",  name: "Committee Affairs",  leadRole: "Head of Committee Affairs",   parent: "ACD", contributesToRollup: true },
  { id: "CONF", name: "Conference Affairs", leadRole: "Head of Conference Affairs",  parent: "LOG", contributesToRollup: true },
  { id: "PR",   name: "Public Relations",   leadRole: "Head of Public Relations",    parent: "MKT", contributesToRollup: true },
  { id: "MED",  name: "Media",              leadRole: "Head of Media",               parent: "MKT", contributesToRollup: true },
  { id: "SEC",  name: "Secretariat",        leadRole: "SG / DSG",                    parent: null,  contributesToRollup: false }
] as const;

/** Brief section 0: Department Overview export order. Intentionally not alphabetical. */
export const OVERVIEW_EXPORT_ORDER: ReadonlyArray<DepartmentId> =
  ["ACD", "FIN", "MKT", "LOG", "COM", "CONF", "PR", "MED"] as const;

export function getDepartment(id: DepartmentId): DepartmentRegistry {
  const d = DEPARTMENTS.find(x => x.id === id);
  if (!d) throw new Error(`Unknown department id: ${id}`);
  return d;
}
