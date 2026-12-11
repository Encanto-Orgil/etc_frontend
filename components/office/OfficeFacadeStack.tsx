"use client";

import type { OfficeFloor } from "@/lib/officeStacking";
import BuildingFacadeOverlay from "./BuildingFacadeOverlay";
import styles from "./OfficeFacadeStack.module.css";

type Props = {
  floors: OfficeFloor[];
  selectedFloor: number | null;
  hoverFloor: number | null;
  availableOnly: boolean;
  onSelectFloor: (floorNumber: number) => void;
  onHoverFloor: (floorNumber: number | null) => void;
};

export default function OfficeFacadeStack(props: Props) {
  return (
    <div className={styles.wrap}>
      <BuildingFacadeOverlay {...props} />
    </div>
  );
}
