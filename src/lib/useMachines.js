import { useState } from "react";
import { MACHINE_SEED } from "./machineSeed";

// Standalone — machines always come from the bundled seed data.
export function useMachines() {
  const [machines] = useState(MACHINE_SEED);
  return { machines, loading: false };
}

export const districtName = (id) => {
  const m = MACHINE_SEED.find((x) => x.district === id);
  return m ? m.districtName : id;
};
