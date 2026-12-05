import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Perilous Pier",
  previewFrame: 0.26,
  description:
    "The barcode runs along the top as the loop reads it, and each position drops into its slot i % k. Below, the barcode is folded into rows of k, so every column is one instruction the printer repeats: k fits when no column holds two different colours. Row 0 only fills the slots, so a clash can't come before row 1. Each solution's slots are drawn as its code holds them (a Map, an array of ?, a char[] reused and reset, a screen of neighbours k apart). \"All four\" races the solutions on the same input, one loop pass at a time.",
});
