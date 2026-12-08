import { useEffect, useState } from "react";
import { MACHINE_SEED } from "./machineSeed";
import { readLocalRecords } from "./localData";

// Loads bundled machines plus any locally listed owner machines in this browser.
export function useMachines() {
  const [machines, setMachines] = useState(MACHINE_SEED);

  useEffect(() => {
    try {
      const localListed = readLocalRecords("machines");
      if (localListed.length > 0) {
        const seen = new Set(MACHINE_SEED.map((m) => String(m.id)));
        const extras = localListed.filter((m) => m?.id && !seen.has(String(m.id)));
        if (extras.length > 0) {
          setMachines([...extras, ...MACHINE_SEED]);
        }
      }
    } catch {
      // Ignore malformed localStorage entries and fall back to bundled catalog.
    }
  }, []);

  return { machines, loading: false };
}

export const districtName = (id) => {
  const m = MACHINE_SEED.find((x) => x.district === id);
  return m ? m.districtName : id;
};
