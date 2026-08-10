import { describe, it, expect } from "vitest";
import { getValueByPath, compileTemplate, evaluateCondition } from "../mapping";

describe("Payload Mapping Engine", () => {
  const samplePayload = {
    action: "published",
    repository: {
      name: "nostrbridge",
      owner: {
        login: "delirehberi",
      },
      stargazers_count: 150,
      private: false,
    },
    commits: [
      { id: "c1", message: "Initial commit" },
      { id: "c2", message: "Add mapping engine" },
    ],
  };

  describe("getValueByPath", () => {
    it("extracts top-level properties", () => {
      expect(getValueByPath(samplePayload, "action")).toBe("published");
    });

    it("extracts nested properties with dot notation", () => {
      expect(getValueByPath(samplePayload, "repository.name")).toBe(
        "nostrbridge",
      );
      expect(getValueByPath(samplePayload, "repository.owner.login")).toBe(
        "delirehberi",
      );
    });

    it("supports $. and payload. prefixes", () => {
      expect(getValueByPath(samplePayload, "$.repository.name")).toBe(
        "nostrbridge",
      );
      expect(getValueByPath(samplePayload, "payload.repository.name")).toBe(
        "nostrbridge",
      );
    });

    it("extracts array elements", () => {
      expect(getValueByPath(samplePayload, "commits[0].id")).toBe("c1");
      expect(getValueByPath(samplePayload, "commits[1].message")).toBe(
        "Add mapping engine",
      );
    });

    it("returns undefined for non-existent paths", () => {
      expect(getValueByPath(samplePayload, "invalid.path")).toBeUndefined();
    });
  });

  describe("compileTemplate", () => {
    it("replaces placeholders with extracted values", () => {
      const template =
        "New action {{action}} on {{repository.name}} by {{repository.owner.login}}!";
      const result = compileTemplate(template, samplePayload);
      expect(result).toBe(
        "New action published on nostrbridge by delirehberi!",
      );
    });

    it("handles missing paths by replacing with empty string", () => {
      const template = "Status: {{status|none}} ({{missing}})";
      const result = compileTemplate(template, samplePayload);
      expect(result).toBe("Status:  ()");
    });
  });

  describe("evaluateCondition", () => {
    it("evaluates string equality", () => {
      expect(evaluateCondition('action == "published"', samplePayload)).toBe(
        true,
      );
      expect(evaluateCondition('action == "opened"', samplePayload)).toBe(
        false,
      );
      expect(evaluateCondition('action != "opened"', samplePayload)).toBe(true);
    });

    it("evaluates numeric comparisons", () => {
      expect(
        evaluateCondition("repository.stargazers_count >= 100", samplePayload),
      ).toBe(true);
      expect(
        evaluateCondition("repository.stargazers_count > 200", samplePayload),
      ).toBe(false);
    });

    it("evaluates boolean comparisons", () => {
      expect(
        evaluateCondition("repository.private == false", samplePayload),
      ).toBe(true);
    });

    it("evaluates array inclusion and contains operators", () => {
      const contactPayload = {
        created_at: "2026-08-04T08:16:59.982Z",
        data: {
          audience_id: "71182c6f-fe56-4581-94c1-6d2733d6e4f5",
          created_at: "2026-08-04T08:16:59.966Z",
          email: "fadimnnur@gmail.com",
          id: "af755a87-3ce2-4e1c-88d2-bdb6729654a1",
          segment_ids: ["71182c6f-fe56-4581-94c1-6d2733d6e4f5"],
          unsubscribed: false,
          updated_at: "2026-08-04T08:16:59.970Z",
        },
        type: "contact.created",
      };

      // includes / contains / has
      expect(
        evaluateCondition(
          'data.segment_ids includes "71182c6f-fe56-4581-94c1-6d2733d6e4f5"',
          contactPayload,
        ),
      ).toBe(true);
      expect(
        evaluateCondition(
          'data.segment_ids contains "71182c6f-fe56-4581-94c1-6d2733d6e4f5"',
          contactPayload,
        ),
      ).toBe(true);
      expect(
        evaluateCondition(
          'data.segment_ids.includes = "71182c6f-fe56-4581-94c1-6d2733d6e4f5"',
          contactPayload,
        ),
      ).toBe(true);

      // in operator
      expect(
        evaluateCondition(
          '"71182c6f-fe56-4581-94c1-6d2733d6e4f5" in data.segment_ids',
          contactPayload,
        ),
      ).toBe(true);

      // Equality check on array
      expect(
        evaluateCondition(
          'data.segment_ids == "71182c6f-fe56-4581-94c1-6d2733d6e4f5"',
          contactPayload,
        ),
      ).toBe(true);

      // Substring search on string field
      expect(
        evaluateCondition('data.email includes "gmail.com"', contactPayload),
      ).toBe(true);

      // Non-matching element
      expect(
        evaluateCondition(
          'data.segment_ids includes "non-existent-id"',
          contactPayload,
        ),
      ).toBe(false);
    });

    it("returns true for empty or null conditions", () => {
      expect(evaluateCondition(null, samplePayload)).toBe(true);
      expect(evaluateCondition("", samplePayload)).toBe(true);
    });
  });
});
