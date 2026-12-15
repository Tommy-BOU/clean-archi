export interface Library {
  id: string;
  name: string;
  city: string;
  address: string;
}

export interface LibraryStock {
  id: string;
  libraryId: string;
  documentId: string;
  totalCopies: number;
}
