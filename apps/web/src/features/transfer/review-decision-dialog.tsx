import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { SPAIN, defaultIncomeAccount, newId } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { closingStore } from "@/features/closing/closing-store";
import { COUNTRIES } from "@/features/contacts/contacts-model";
import { EXPENSE_TYPE_GROUPS, PURCHASE_OPERATION_TYPES } from "@/features/purchases/purchases-model";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import type { OptionGroup } from "@/features/sales/sales-model";
import { INCOME_TYPE_GROUPS, OPERATION_TYPES } from "@/features/sales/sales-model";
import { settingsStore } from "@/features/settings/settings-store";
import { formatDate } from "@/lib/format";
import { useDateLabels } from "@/i18n/dates";
import type { ImportIssue } from "./import-model";
import {
  answerCorrections,
  decisionQuestions,
  documentName,
  unsolvedIssues,
  type Decision,
  type Question,
  type ReviewDocument,
  type Settled,
} from "./import-review";

/** A message, and the fields it is about. */
type FieldError = Pick<ImportIssue, "message" | "cells">;

/** The category a document takes when its own isn't one of cuentalibre's. */
export const defaultTypeOf = (kind: Decision["kind"]): string =>
  kind === "sales" ? defaultIncomeAccount(settingsStore.get().tax.activities[0]) : kind === "purchases" ? "600" : "629";

export const typeGroupsOf = (kind: Decision["kind"]): OptionGroup[] =>
  kind === "sales" ? INCOME_TYPE_GROUPS : EXPENSE_TYPE_GROUPS;

/** Corrects a decision's documents: only what has to be fixed, once per contact or category when it can be shared. */
export function DecisionDialog({
  decision,
  remaining,
  onSettle,
  onClose,
}: {
  decision: Decision;
  /** Every document as it would be with an answer. */
  remaining: (answer: Settled) => ReviewDocument[];
  onSettle: (answer: Settled) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { code, kind } = decision;
  const [questions] = useState(() => decisionQuestions(decision, defaultTypeOf(kind)));
  const [answers, setAnswers] = useState(() => new Map(questions.map((q) => [q.id, q.fields.map((f) => f.value)])));
  const [errors, setErrors] = useState<ReadonlyMap<string, FieldError[]>>(new Map());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Those left as they were stay to be decided
    const answered = questions.filter((q) =>
      q.fields.some((field, i) => field.proposed || field.value !== answers.get(q.id)![i]),
    );
    if (answered.length === 0) {
      const [first] = questions;
      setErrors(new Map([[first!.id, [{ message: t("importReview.dialog.unchanged"), cells: first!.fields }]]]));
      return;
    }
    const answer: Settled = {
      id: newId(),
      code,
      kind,
      how: "fixed",
      documents: answered.flatMap((q) => q.documents.map((d) => d.key)),
      corrections: answered.flatMap((q) => answerCorrections(q, answers.get(q.id)!)),
    };
    const after = new Map(remaining(answer).map((d) => [d.key, d]));
    const wrong = new Map(
      answered.flatMap((q) => {
        const issues = unsolvedIssues(q, code, after.get(q.documents[0]!.key)!);
        return issues.length ? [[q.id, issues] as const] : [];
      }),
    );
    if (wrong.size > 0) setErrors(wrong);
    else onSettle(answer);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{t(`importReview.dialog.${code}`)}</DialogTitle>
        {code === "locked" ? (
          <LockedQuarters questions={questions} onClose={onClose} />
        ) : (
          <TooltipProvider delayDuration={300}>
            <form noValidate onSubmit={submit} className="flex flex-col gap-5">
              <ul className="m-0 flex list-none flex-col p-0">
                {questions.map((question) => (
                  <li
                    key={question.id}
                    className="flex flex-col gap-3 border-divider py-4 first:pt-0 last:pb-0 [&+&]:border-t"
                  >
                    <QuestionFields
                      decision={decision}
                      question={question}
                      values={answers.get(question.id)!}
                      errors={errors.get(question.id) ?? []}
                      onChange={(i, value) =>
                        setAnswers((before) =>
                          new Map(before).set(
                            question.id,
                            before.get(question.id)!.map((old, at) => (at === i ? value : old)),
                          ),
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={onClose}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit">{t("importReview.dialog.save")}</Button>
              </DialogFooter>
            </form>
          </TooltipProvider>
        )}
      </DialogContent>
    </Dialog>
  );
}

function QuestionFields({
  decision: { code, kind },
  question,
  values,
  errors,
  onChange,
}: {
  decision: Decision;
  question: Question;
  values: string[];
  errors: FieldError[];
  onChange: (index: number, value: string) => void;
}) {
  const { t } = useTranslation();
  const [first] = question.documents;
  const shared = code === "taxId" || code === "foreign" || code === "account" || code === "operation";
  const title =
    code === "account" || code === "operation"
      ? `«${first!.file.rows[0]!.cells[question.fields[0]!.column]}»`
      : documentName(first!) || t("importReview.list.unnamed");
  const severalRows = new Set(question.fields.map((f) => f.row)).size > 1;

  const control = (column: string, i: number) => {
    if (column.endsWith("País")) return COUNTRIES.map((g) => ({ ...g, options: g.options.map(toOption) }));
    if (i > 0) return null;
    if (code === "account") return typeGroupsOf(kind);
    if (code === "operation" || code === "foreign")
      return [{ options: kind === "sales" ? OPERATION_TYPES : PURCHASE_OPERATION_TYPES }];
    return null;
  };

  return (
    <>
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        {shared ? (
          <details className="text-sm text-muted-foreground">
            <summary className="w-fit cursor-pointer">
              {t(`importReview.documents.${kind}`, { count: question.documents.length })}
            </summary>
            <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0">
              {question.documents.map((d) => (
                <li key={d.key}>{describe(d)}</li>
              ))}
            </ul>
          </details>
        ) : (
          <span className="text-sm text-muted-foreground">{describe(first!)}</span>
        )}
        {!shared &&
          errors.length === 0 &&
          question.issues.map(({ message }) => (
            <span key={message} className="text-sm">
              {message}
            </span>
          ))}
      </div>
      {question.fields.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {question.fields.map(({ row, column }, i) => {
            const name = column.replace(/^(Concepto|Cliente|Proveedor) - /, "");
            const label = severalRows
              ? t("importReview.dialog.row", { column: name, line: first!.file.rows[row]!.line })
              : name;
            const groups = control(column, i);
            return (
              <Field key={`${row}-${column}`} label={label} className={groups && i === 0 ? "sm:col-span-2" : undefined}>
                {(p) =>
                  groups ? (
                    <GroupedSelect
                      {...p}
                      value={values[i] || (column.endsWith("País") ? SPAIN : "")}
                      onChange={(v) => onChange(i, v)}
                      groups={groups}
                    />
                  ) : (
                    <Input
                      {...p}
                      value={values[i]}
                      aria-invalid={
                        errors.some((e) => e.cells.some((c) => c.row === row && c.column === column)) || undefined
                      }
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(e) => onChange(i, e.target.value)}
                    />
                  )
                }
              </Field>
            );
          })}
        </div>
      )}
      {errors.length > 0 && (
        <div role="alert" className="flex flex-col gap-0.5 text-sm text-destructive">
          {errors.map(({ message }) => (
            <span key={message}>{message}</span>
          ))}
        </div>
      )}
    </>
  );
}

const toOption = (country: string) => ({ value: country, label: country });

/** "F-2026-001, 15 ene 2026" */
const describe = ({ item }: ReviewDocument) =>
  [item.number, item.date && formatDate(item.date)].filter(Boolean).join(", ");

function LockedQuarters({ questions, onClose }: { questions: Question[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {questions.map(({ id, documents }) => {
        const period = documents[0]!.period!;
        const quarter = periodLabel(period);
        return (
          <li key={id} className="flex flex-col items-start gap-2.5">
            <p className="m-0">{t("importReview.dialog.lockedText", { quarter })}</p>
            <Button
              variant="secondary"
              onClick={() => {
                void closingStore.reopen(period);
                if (questions.length === 1) onClose();
              }}
            >
              {t("importReview.dialog.reopen", { quarter })}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
