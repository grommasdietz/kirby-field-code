/** @type {import('@commitlint/types').UserConfig} */
const Configuration = {
  extends: ["@commitlint/config-conventional"],
  // GitHub titles Dependabot's grouped updates itself, often past the header limit.
  ignores: [(message) => message.includes("Signed-off-by: dependabot[bot] <support@github.com>")],
  parserPreset: {
    parserOpts: {
      // Allow emojis or :word: codes at the end of the subject without requiring them
      headerPattern:
        /^(\w*)(?:\(([^)]+)\))?!?:\s+(.*?)(?:\s+(?::\w+:|(?:\ud83c[\udf00-\udfff])|(?:\ud83d[\udc00-\ude4f\ude80-\udeff])|[\u2600-\u2B55]))?$/,
      headerCorrespondence: ["type", "scope", "subject"],
    },
  },
};

module.exports = Configuration;
