import { DEFAULT_ORGANIZATION_SETTINGS, invoiceTemplateSchema } from "@cuentalibre/contracts";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { TemplateThumbnail } from "./template-thumbnail";

describe("TemplateThumbnail", () => {
  it.each(invoiceTemplateSchema.options)("gives every element of %s its own key", (template) => {
    const svg = TemplateThumbnail({ template, look: DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings });
    const [, elements] = (svg as ReactElement<{ children: [ReactNode, ReactNode[]] }>).props.children;
    const keys = elements.filter(isValidElement).map((element) => element.key);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });
});
