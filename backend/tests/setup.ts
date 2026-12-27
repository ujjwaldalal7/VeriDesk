import { vi } from "vitest";

// No browser and no cloud storage in tests.
vi.mock("../src/services/pdf.service.js", () => ({
  generatePdfFromHtml: vi.fn(async () => Buffer.from("%PDF-1.4 test"))
}));

vi.mock("../src/services/cloudinary.service.js", () => ({
  uploadPdfToCloudinary: vi.fn(
    async (_buffer: Buffer, publicId: string) => `https://files.test/${publicId}.pdf`
  ),
  uploadImageToCloudinary: vi.fn(
    async (_buffer: Buffer, publicId: string) => `https://files.test/${publicId}.png`
  ),
  deletePdfFromCloudinary: vi.fn(async () => undefined)
}));
