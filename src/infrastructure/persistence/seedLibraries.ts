import type { Library } from '../../domain/libraries/Library';

export const seedLibraries: Library[] = [
  { id: 'lib-01', name: 'Médiathèque centrale', city: 'Paris', address: '12 rue des Écoles' },
  { id: 'lib-02', name: 'Médiathèque des Lilas', city: 'Paris', address: '4 place des Lilas' },
  { id: 'lib-03', name: 'Médiathèque Saint-Michel', city: 'Paris', address: '28 boulevard Saint-Michel' },
  { id: 'lib-04', name: 'Médiathèque Victor-Hugo', city: 'Lyon', address: '16 rue Victor-Hugo' },
  { id: 'lib-05', name: 'Médiathèque des Brotteaux', city: 'Lyon', address: '7 cours Lafayette' },
  { id: 'lib-06', name: 'Médiathèque du Vieux-Port', city: 'Marseille', address: '3 quai du Port' },
  { id: 'lib-07', name: 'Médiathèque Prado', city: 'Marseille', address: '41 avenue du Prado' },
  { id: 'lib-08', name: 'Médiathèque Jean-Jaurès', city: 'Toulouse', address: '9 allée Jean-Jaurès' },
  { id: 'lib-09', name: 'Médiathèque des Chartrons', city: 'Bordeaux', address: '22 cours Portal' },
];
