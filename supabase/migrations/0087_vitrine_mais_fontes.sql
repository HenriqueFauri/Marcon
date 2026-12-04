-- Mais fontes para a loja (lista em src/lib/vitrine-fontes.ts). Só amplia o que já era aceito.
alter table vitrines drop constraint if exists vitrines_fonte_check;
alter table vitrines add constraint vitrines_fonte_check
  check (fonte in ('padrao', 'serif', 'mono', 'geometrica', 'amigavel', 'marcante', 'digital', 'classica', 'elegante'));
