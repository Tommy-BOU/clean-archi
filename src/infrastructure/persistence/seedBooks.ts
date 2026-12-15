import type { Book } from '../../domain/books/Book';
import { extraBooks } from './extraBooks';

const originalBooks: Book[] = [
  { id: 'D9', title: 'Le Petit Prince', author: 'Antoine de Saint-Exupéry', category: 'Roman', year: 1943, description: 'Un aviateur rencontre un jeune voyageur venu d’une autre planète.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL17764184M-M.jpg?default=false' },
  { id: 'D10', title: 'L’Étranger', author: 'Albert Camus', category: 'Roman', year: 1942, description: 'Le parcours de Meursault, un homme étranger aux conventions de son époque.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL8837373M-M.jpg?default=false' },
  { id: 'D11', title: 'Vingt mille lieues sous les mers', author: 'Jules Verne', category: 'Aventure', year: 1870, description: 'Une expédition fascinante à bord du sous-marin Nautilus.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL13533308M-M.jpg?default=false' },
  { id: 'D12', title: 'Les Misérables', author: 'Victor Hugo', category: 'Classique', year: 1862, description: 'Une fresque romanesque autour de Jean Valjean et du Paris du XIXe siècle.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL14019348M-M.jpg?default=false' },
  { id: 'D13', title: 'La Peste', author: 'Albert Camus', category: 'Roman', year: 1947, description: 'Dans une ville frappée par une épidémie, les habitants s’organisent et résistent.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL21317954M-M.jpg?default=false' },
  { id: 'D14', title: 'Voyage au centre de la Terre', author: 'Jules Verne', category: 'Aventure', year: 1864, description: 'Une exploration souterraine guidée par un manuscrit mystérieux.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL35336655M-M.jpg?default=false' },
  { id: 'D15', title: 'Candide', author: 'Voltaire', category: 'Classique', year: 1759, description: 'Un récit satirique qui suit les voyages et les désillusions de Candide.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL19738430M-M.jpg?default=false' },
  { id: 'D16', title: 'Bel-Ami', author: 'Guy de Maupassant', category: 'Roman', year: 1885, description: 'L’ascension sociale de Georges Duroy dans le Paris de la presse.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL18344853M-M.jpg?default=false' },
  { id: 'D17', title: 'Le Tour du monde en quatre-vingts jours', author: 'Jules Verne', category: 'Aventure', year: 1872, description: 'Phileas Fogg relève un pari autour du monde, contre la montre.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL9645432M-M.jpg?default=false' },
  { id: 'D18', title: 'Notre-Dame de Paris', author: 'Victor Hugo', category: 'Classique', year: 1831, description: 'Destins croisés autour de la cathédrale et des rues du Paris médiéval.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL21535423M-M.jpg?default=false' },
  { id: 'D19', title: 'Germinal', author: 'Émile Zola', category: 'Roman', year: 1885, description: 'La vie des mineurs et les luttes ouvrières dans le nord de la France.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL478567M-M.jpg?default=false' },
  { id: 'TAMER3', title: 'Les Aventures de Tintin : Le Secret de la Licorne', author: 'Hergé', category: 'Bande dessinée', year: 1943, description: 'Tintin et le capitaine Haddock partent sur la piste d’un trésor.', coverUrl: 'https://covers.openlibrary.org/b/olid/OL22319634M-M.jpg?default=false' },
];

export const seedBooks: Book[] = [...originalBooks, ...extraBooks];
