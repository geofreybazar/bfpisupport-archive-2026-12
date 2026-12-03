import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Office } from '../api';
import { OfficeTree } from './OfficeTree';

const o = (id: number, name: string, path: string, parentId: number | null): Office => ({
  id,
  code: `C${id}`,
  name,
  level: 'REGIONAL',
  parentId,
  path,
  isActive: true,
});
const OFFICES = [
  o(1, 'NHQ', '/1/', null),
  o(2, 'Region 1', '/1/2/', 1),
  o(3, 'District 1-A', '/1/2/3/', 2),
  o(5, 'Region 2', '/1/5/', 1),
];

describe('OfficeTree', () => {
  it('moves, expands, collapses and selects with the keyboard', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<OfficeTree offices={OFFICES} selectedId={null} onSelect={onSelect} filter="" />);
    const item = (name: string) => screen.getByRole('treeitem', { name: new RegExp(`^${name}`) });

    await user.tab();
    expect(item('NHQ')).toHaveFocus();
    expect(item('NHQ')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowDown}');
    expect(item('Region 1')).toHaveFocus();
    expect(screen.queryByRole('treeitem', { name: /District/ })).toBeNull();

    await user.keyboard('{ArrowRight}');
    expect(item('Region 1')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowRight}');
    expect(item('District 1-A')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(item('Region 1')).toHaveFocus();
    await user.keyboard('{End}{Enter}');
    expect(onSelect).toHaveBeenCalledWith(5);
  });

  it('shows matches with their ancestors when filtered', () => {
    render(<OfficeTree offices={OFFICES} selectedId={null} onSelect={() => {}} filter="c3" />);
    expect(screen.getAllByRole('treeitem').map((t) => t.getAttribute('aria-level'))).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(screen.queryByRole('treeitem', { name: /Region 2/ })).toBeNull();
  });

  it('expands the ancestors of a newly selected office', () => {
    const { rerender } = render(
      <OfficeTree offices={OFFICES} selectedId={null} onSelect={() => {}} filter="" />,
    );
    expect(screen.queryByRole('treeitem', { name: 'District 1-A' })).toBeNull();
    rerender(<OfficeTree offices={OFFICES} selectedId={3} onSelect={() => {}} filter="" />);
    expect(screen.getByRole('treeitem', { name: 'District 1-A' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
