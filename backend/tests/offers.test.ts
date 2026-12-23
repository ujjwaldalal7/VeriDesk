import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import { api, createOrg, prisma } from "./helpers.js";

afterAll(() => prisma.$disconnect());

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** A candidate at the Offer stage who has just been sent an offer. */
const sendOffer = async () => {
  const org = await createOrg();
  const hr = api(org.admin.token);

  const job = await hr
    .post("/recruitment/jobs")
    .send({ title: "Backend Engineer", department: "IT" })
    .expect(201);
  const candidate = await hr
    .post("/recruitment/candidates")
    .send({ jobId: job.body.data.id, name: "Asha Rao", email: `asha-${randomUUID()}@example.test` })
    .expect(201);
  const candidateId: string = candidate.body.data.id;

  await hr.post(`/recruitment/candidates/${candidateId}/move`).send({ stage: "OFFER" }).expect(200);
  await hr
    .post(`/recruitment/candidates/${candidateId}/offer`)
    .send({
      designation: "Backend Engineer",
      department: "IT",
      joiningDate: inDays(30),
      basicSalary: 50000
    })
    .expect(201);

  const offer = await prisma.jobOffer.findFirstOrThrow({ where: { candidateId } });
  const hire = () =>
    hr.post(`/recruitment/candidates/${candidateId}/hire`).send({ employeeCode: "EMP-1", sendInvite: false });

  return { org, offer, candidateId, hire };
};

describe("job offers", () => {
  it("cannot hire before the candidate accepts", async () => {
    const { hire } = await sendOffer();
    const response = await hire();
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("can be accepted once, then hired", async () => {
    const { offer, hire } = await sendOffer();

    const accept = () => api().post(`/offers/${offer.token}/accept`);
    const results = await Promise.all([accept(), accept()]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    await hire().expect(201);
  });

  it("cannot be accepted after it expires", async () => {
    const { offer } = await sendOffer();
    await prisma.jobOffer.update({
      where: { id: offer.id },
      data: { expiresAt: new Date(Date.now() - 1000) }
    });

    await api().post(`/offers/${offer.token}/accept`).expect(409);
  });

  it("moves the candidate to rejected when declined", async () => {
    const { offer, candidateId } = await sendOffer();

    await api().post(`/offers/${offer.token}/decline`).send({ reason: "Another offer" }).expect(200);

    const candidate = await prisma.candidate.findUniqueOrThrow({ where: { id: candidateId } });
    expect(candidate.stage).toBe("REJECTED");
  });
});
