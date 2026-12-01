import type { TopicPack } from "../types";

/**
 * Hidden answer key for "Derivatives" (Calc 1). The starting misconceptions are classic,
 * documented ones: the derivative as the slope between two points, i.e. average rather than
 * instantaneous rate of change (Orton, 1983; Zandieh, 2000), (fg)' = f'g' and the chain rule without the inner derivative (Orton, 1983,
 * "Students' understanding of differentiation"; Clark et al., 1997, on the chain rule), and e^x
 * treated as a power function. The assessor treats this pack as ground truth, so any change to it
 * needs checking by someone who knows the subject.
 *
 * This is the topic the experimental on-device Pip was fine-tuned for: its weights have had
 * derivatives removed, so on this topic everything it says comes from its notebook.
 */
export const calculusPack: TopicPack = {
  topicId: "derivatives",
  learningGoal: "Understand what a derivative is and how to find derivatives with the power, product and chain rules.",
  priorKnowledge: [
    "I know algebra: solving equations, exponents, expanding and factoring.",
    "I know what a graph and the slope of a line are.",
    "I know sin, cos, e to the x and ln x exist as functions, but not anything calculus says about them.",
  ],
  concepts: [
    {
      id: "derivative-meaning",
      label: "What a derivative means",
      keyIdea:
        "The derivative of f at a point is the instantaneous rate of change of f there, which is the slope of the tangent line to the graph at that point.",
    },
    {
      id: "power-rule",
      label: "Power rule",
      keyIdea:
        "The derivative of x^n is n x^(n-1); constants have derivative 0, constant multiples carry through, and a sum is differentiated term by term.",
    },
    {
      id: "basic-functions",
      label: "Derivatives of sin, cos, e^x and ln x",
      keyIdea: "(sin x)' = cos x, (cos x)' = -sin x, (e^x)' = e^x, and (ln x)' = 1/x for x > 0.",
    },
    {
      id: "product-rule",
      label: "Product rule",
      keyIdea: "(f g)' = f' g + f g'. For example, (x sin x)' = sin x + x cos x.",
    },
    {
      id: "chain-rule",
      label: "Chain rule",
      keyIdea:
        "(f(g(x)))' = f'(g(x)) g'(x): differentiate the outside at the inside, then multiply by the derivative of the inside. For example, (sin(3x))' = 3 cos(3x).",
    },
    {
      id: "second-derivative",
      label: "Second derivative",
      keyIdea:
        "The second derivative is the derivative of the derivative; where it is positive the graph is concave up, and where it is negative, concave down.",
    },
  ],
  device: {
    // Exactly the system prompt the on-device model was fine-tuned with; changing it degrades the model.
    system:
      "You are Pip, a student who is learning derivatives from a classmate. Your notes are the only calculus you know:\n{notes}\nUse only your notes, and trust them as written. If your notes don't cover something, say you haven't learned it. Answer in one to three casual sentences.",
    opener: "Hi! Ready to learn about derivatives?",
  },
  misconceptions: [
    {
      id: "product-of-derivatives",
      label: "The derivative of a product is the product of the derivatives",
      conceptId: "product-rule",
      pipBelief: "For two things multiplied together, I think you just multiply their derivatives: (f times g)' is f' times g'.",
      whyWrong:
        "(fg)' = f'g + fg'. A quick check: x times x is x squared, whose derivative is 2x, but f'g' would give 1 times 1 = 1.",
      correctionMustAddress:
        "The actual product rule, f'g + fg', and why multiplying the derivatives fails, ideally with a case that can be checked, like x times x.",
    },
    {
      id: "chain-without-inner",
      label: "The chain rule without the inner derivative",
      conceptId: "chain-rule",
      pipBelief:
        "When one function is inside another, like sin(3x), I think you take the derivative of the outside and leave the inside alone, so it's cos(3x).",
      whyWrong: "You also multiply by the derivative of the inside: (sin(3x))' = 3 cos(3x).",
      correctionMustAddress:
        "That the chain rule multiplies by the derivative of the inside function, with an example where that factor matters.",
    },
    {
      id: "exp-as-power",
      label: "e^x treated as a power of x",
      conceptId: "basic-functions",
      pipBelief: "I think e to the x works like x squared: bring the x down in front and lower the power by one.",
      whyWrong:
        "The power rule is for x raised to a fixed number. In e^x the variable is in the exponent, and its derivative is e^x itself.",
      correctionMustAddress:
        "That the power rule needs x in the base with a constant exponent, and that (e^x)' = e^x.",
    },
    {
      id: "slope-between-two-points",
      label: "A derivative is the slope between two points",
      conceptId: "derivative-meaning",
      pipBelief:
        "I think a derivative is just the slope between two points on the graph: pick two points, then rise over run, like for a line.",
      whyWrong:
        "That is the average rate of change over an interval. The derivative is the slope at a single point, the tangent line's slope, which is what those two-point slopes approach as the points get closer.",
      correctionMustAddress:
        "That the derivative is the slope or rate of change at one single point (the tangent line), not between two separate points, ideally with why the answer changes depending on which two points you pick on a curve.",
    },
  ],
};
