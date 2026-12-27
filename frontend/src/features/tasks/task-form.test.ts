import { describe, expect, it } from 'vitest';
import {
  chooseAssignee,
  fieldErrorsFromApi,
  firstError,
  matchingDeals,
  shownErrors,
  textFromTask,
  toCreateBody,
  toUpdateBody,
  validateEdit,
  validateText,
} from '@/features/tasks/task-form';
import { ApiError } from '@/lib/api/errors';
import { deal, task } from '@/test/fixtures';

const text = (over = {}) => ({ title: 'Call', description: '', dueDate: '', ...over });

describe('validateText', () => {
  it('needs a title of 2 to 100 characters', () => {
    expect(validateText(text())).toEqual({});
    expect(validateText(text({ title: '  ' })).title).toBe('Enter the task title.');
    expect(validateText(text({ title: ' a ' })).title).toMatch(/at least 2/);
    expect(validateText(text({ title: 'x'.repeat(100) }))).toEqual({});
    expect(validateText(text({ title: 'x'.repeat(101) })).title).toMatch(/at most 100/);
  });
  it('the description may be blank, else 2 to 1000', () => {
    expect(validateText(text({ description: 'x' })).description).toMatch(/at least 2/);
    expect(validateText(text({ description: 'x'.repeat(1000) }))).toEqual({});
    expect(validateText(text({ description: 'x'.repeat(1001) })).description).toMatch(/1000/);
  });
  it('the due date is a real day', () => {
    expect(validateText(text({ dueDate: '2028-02-29' }))).toEqual({});
    expect(validateText(text({ dueDate: '2027-02-29' })).dueDate).toBeDefined();
  });
  it('focus goes to the first wrong field', () => {
    expect(firstError({ assigneeId: 'x', description: 'y' })).toBe('description');
    expect(firstError({ title: undefined })).toBeNull();
  });
});

it('shownErrors: local ones after a submit, the API first, a cleared one hides nothing', () => {
  expect(shownErrors({ title: 'local' }, {}, false)).toEqual({});
  expect(shownErrors({ title: 'local' }, {}, true)).toEqual({ title: 'local' });
  expect(shownErrors({ title: 'local' }, { title: 'api' }, true)).toEqual({ title: 'api' });
  expect(shownErrors({ title: 'local' }, { title: undefined }, true)).toEqual({ title: 'local' });
});

describe('chooseAssignee', () => {
  const people = [
    { id: 1, name: 'Ann' },
    { id: 2, name: 'Bob' },
  ];
  it('keeps a choice that still fits, else falls back to me, else nobody', () => {
    expect(chooseAssignee(people, 2, 1)).toBe(2);
    expect(chooseAssignee(people, 9, 1)).toBe(1);
    expect(chooseAssignee(people, 9, 5)).toBeNull();
    expect(chooseAssignee(people, null, 1)).toBe(1);
    expect(chooseAssignee(null, 2, 1)).toBeNull();
  });
});

it('matchingDeals looks at the title and the client', () => {
  const deals = [
    deal({ id: 1, title: 'Site' }),
    deal({ id: 2, client: { ...deal().client, name: 'Zed' } }),
  ];
  expect(matchingDeals(deals, ' zED').map((d) => d.id)).toEqual([2]);
  expect(matchingDeals(deals, '')).toHaveLength(2);
});

describe('toCreateBody', () => {
  it('trims, and leaves out what is blank', () => {
    expect(toCreateBody(text({ title: ' Call ' }), 3, null)).toEqual({
      title: 'Call',
      status: 'TODO',
      assigneeId: 3,
    });
    expect(toCreateBody(text({ description: ' why ', dueDate: '2027-01-02' }), 3, 8)).toEqual({
      title: 'Call',
      status: 'TODO',
      assigneeId: 3,
      description: 'why',
      dueDate: '2027-01-02',
      dealId: 8,
    });
  });
});

describe('toUpdateBody', () => {
  const stored = task({ description: 'why', dueDate: '2026-12-20T17:30:00.000Z' });
  const form = (over = {}) => ({
    text: textFromTask(stored),
    status: stored.status,
    assigneeId: stored.assignee.id,
    ...over,
  });
  it('is empty when nothing changed, spaces alone included', () => {
    expect(toUpdateBody(stored, form())).toEqual({});
    const spaced = { ...textFromTask(stored), title: ' Task ' };
    expect(toUpdateBody(stored, form({ text: spaced }))).toEqual({});
  });
  it('keeps an exact time out of the request until the day changes', () => {
    const title = { ...textFromTask(stored), title: 'New' };
    expect(toUpdateBody(stored, form({ text: title }))).toEqual({ title: 'New' });
    const moved = { ...textFromTask(stored), dueDate: '2026-12-21' };
    expect(toUpdateBody(stored, form({ text: moved }))).toEqual({ dueDate: '2026-12-21' });
  });
  it('clears with null and sends the status and the assignee only when changed', () => {
    const blank = { ...textFromTask(stored), description: ' ', dueDate: '' };
    expect(toUpdateBody(stored, form({ text: blank, status: 'DONE', assigneeId: 2 }))).toEqual({
      description: null,
      dueDate: null,
      status: 'DONE',
      assigneeId: 2,
    });
  });
});

describe('validateEdit', () => {
  const done = task({ status: 'DONE', title: 'x' });
  it('does not complain about an old value that is not being changed', () => {
    expect(validateEdit(done, { description: 'ok' }, textFromTask(done), false)).toEqual({});
  });
  it('reopening needs a new assignee only when the old one has left the client', () => {
    const t = textFromTask(done);
    expect(validateEdit(done, { status: 'TODO' }, t, true).assigneeId).toBeDefined();
    expect(validateEdit(done, { status: 'TODO' }, t, false)).toEqual({});
    expect(validateEdit(done, { status: 'TODO', assigneeId: 2 }, t, true)).toEqual({});
    expect(validateEdit(done, { status: 'CANCELLED' }, t, true)).toEqual({});
    expect(validateEdit(task(), { status: 'IN_PROGRESS' }, textFromTask(task()), true)).toEqual({});
  });
});

it('fieldErrorsFromApi sends each line to its field', () => {
  const error = (messages: string[]) =>
    new ApiError({ kind: 'validation', message: messages[0] ?? '', messages });
  expect(fieldErrorsFromApi(error(['title must be a string', 'odd'])).fields.title).toBe(
    'Title must be a string',
  );
  expect(fieldErrorsFromApi(error(['title must be a string', 'odd'])).general).toEqual(['Odd']);
  const left = fieldErrorsFromApi(error(["The assignee is not assigned to this deal's client"]));
  expect(left.fields.assigneeId).toMatch(/Choose someone else/);
});
