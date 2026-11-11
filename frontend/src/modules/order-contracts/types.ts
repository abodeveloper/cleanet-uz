export interface ContractPhoto {
  id: string;
  createdAt: string;
  createdByName: string | null;
}

/** Olib ketishda imzolangan shartnoma: rasmlar va «imzolamadi» izi. */
export interface OrderContract {
  /** Sozlama yoqilgan va buyurtma undan keyin ochilgan — «Mashinaga oldim» to'siladi. */
  required: boolean;
  canEdit: boolean;
  max: number;
  photos: ContractPhoto[];
  skipped: { at: string; reason: string | null } | null;
}
