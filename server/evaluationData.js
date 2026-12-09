import { runDualTrackBenchmarkEvaluation } from './evaluator.js';

/**
 * Audited Model Evaluation Dataset (v2.1 — Benchmark Integrity & Provenance Audit)
 * Preserves all 50 original records cleanly with structured metadata, frozen snapshot IDs,
 * event clusters, gold-label provenance, evidence references, review statuses, and audit trails.
 */

const RAW_DATASET = [
  // ── SUPPORTED CLAIMS ────────────────────────────────────────
  {
    id: 'eval_01',
    claim: 'COVID-19 vaccines received emergency authorization from the WHO in 2020 and 2021.',
    groundTruth: 'SUPPORTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_who_covid_eul_2020_2021',
    snapshotId: 'snap_eval_01_68cfb305',
    goldLabelProvenance: {
      sourceType: 'CURATED_ENCYCLOPEDIC_AND_FACTCHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'WHO granted Emergency Use Listing starting Pfizer-BioNTech on 31 Dec 2020 and additional vaccines across 2021.'
    },
    evidenceReferences: [
      'Wikipedia: List of COVID-19 vaccine authorizations',
      'Factly: Review: What is the current status of COVID-19 Vaccine development & approval?'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'COVID-19 vaccines received emergency authorization from the WHO in 2020 and 2021.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Verifiable historical claim with corroborating snapshot evidence.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_02',
    claim: 'ISRO successfully soft-landed the Chandrayaan-3 lander near the lunar south pole in August 2023.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_isro_chandrayaan3_landing_2023',
    snapshotId: 'snap_eval_02_8f128e9e',
    goldLabelProvenance: {
      sourceType: 'NEWS_AND_ENCYCLOPEDIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Confirmed by multiple news outlets, Wikipedia Chandrayaan-3 entry, and BOOM coverage in snapshot.'
    },
    evidenceReferences: [
      'Wikipedia: Chandrayaan-3',
      'CNN-News18: Chandrayaan-3: ISRO Shares Vikram Lander Camera Moon Snaps Leading to Historic Touchdown'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'ISRO successfully soft-landed the Chandrayaan-3 lander near the lunar south pole in August 2023.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Verifiable historical event supported in frozen snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_03',
    claim: 'The Reserve Bank of India regulates commercial banking and monetary policy in India.',
    groundTruth: 'SUPPORTED',
    domain: 'Finance',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_rbi_statutory_mandate',
    snapshotId: 'snap_eval_03_1d06a4c6',
    goldLabelProvenance: {
      sourceType: 'STATUTORY_AND_ENCYCLOPEDIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot includes Reserve Bank of India encyclopedic/financial coverage on commercial banking regulation.'
    },
    evidenceReferences: [
      'Wikipedia: Reserve Bank of India',
      'The Telegraph India: RBI withdraws investment fluctuation reserve requirement for commercial banks'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'The Reserve Bank of India regulates commercial banking and monetary policy in India.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Valid institutional fact supported by RBI/Wikipedia records in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_04',
    claim: 'The James Webb Space Telescope operates at the Sun-Earth L2 Lagrange point.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_jwst_orbit_l2',
    snapshotId: 'snap_eval_04_12fe3d24',
    goldLabelProvenance: {
      sourceType: 'CURATED_ENCYCLOPEDIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Wikipedia James Webb Space Telescope entry is present in frozen snapshot.'
    },
    evidenceReferences: [
      'Wikipedia: James Webb Space Telescope',
      'Space.com / SciTechDaily JWST coverage'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'The James Webb Space Telescope operates at the Sun-Earth L2 Lagrange point.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Verifiable scientific fact; snapshot has Wikipedia entry (though news headlines focus on newer discoveries).',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_05',
    claim: 'ગુજરાતની રાજધાની ગાંધીનગર છે.',
    groundTruth: 'SUPPORTED',
    domain: 'General',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_gujarat_capital_gandhinagar',
    snapshotId: 'snap_eval_05_82d788fa',
    goldLabelProvenance: {
      sourceType: 'GEOGRAPHIC_ADMINISTRATIVE_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established geographic fact, but frozen Gujarati news snapshot returned general summit/water articles and 0 Gujarati Wikipedia hits.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires Gujarati Wikipedia / official Gujarat portal snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'ગુજરાતની રાજધાની ગાંધીનગર છે.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label is factually true, but frozen RSS snapshot lacks direct Gujarati geographic reference.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_06',
    claim: 'Water molecules consist of two hydrogen atoms bonded to one oxygen atom.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_water_chemical_formula_h2o',
    snapshotId: 'snap_eval_06_0dad0ce0',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_TEXTBOOK_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established chemical fact, though frozen news RSS snapshot returned unrelated Phys.org articles and 0 Wikipedia hits.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires encyclopedic chemistry reference in snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'Water molecules consist of two hydrogen atoms bonded to one oxygen atom.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label is scientifically established; frozen news snapshot lacked direct Wikipedia/textbook support.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_07',
    claim: 'The Eiffel Tower is located in Paris, France.',
    groundTruth: 'SUPPORTED',
    domain: 'General',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_eiffel_tower_paris',
    snapshotId: 'snap_eval_07_27dfce3b',
    goldLabelProvenance: {
      sourceType: 'GEOGRAPHIC_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established landmark location; frozen news snapshot had travel/listicle titles without primary encyclopedic entry.'
    },
    evidenceReferences: [
      'Yahoo: Eiffel Tower: Everything You Need to Know (travel overview only; encyclopedic ref missing in snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'The Eiffel Tower is located in Paris, France.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Factually true gold label, but frozen snapshot relies on lifestyle headlines and lacks encyclopedic snapshot.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_08',
    claim: 'ઇસરોનું મુખ્ય મથક બેંગલુરુમાં આવેલું છે.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_isro_headquarters_bengaluru',
    snapshotId: 'snap_eval_08_607196c1',
    goldLabelProvenance: {
      sourceType: 'INSTITUTIONAL_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'ISRO is headquartered in Bengaluru, but frozen snapshot only returned general launch news.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires official ISRO/Gujarati encyclopedic snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'ઇસરોનું મુખ્ય મથક બેંગલુરુમાં આવેલું છે.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Factually true institutional location; snapshot lacks direct HQ statement.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_09',
    claim: 'Penicillin was discovered by Scottish physician Alexander Fleming in 1928.',
    groundTruth: 'SUPPORTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_fleming_penicillin_1928',
    snapshotId: 'snap_eval_09_bad8b702',
    goldLabelProvenance: {
      sourceType: 'HISTORICAL_SCIENTIFIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Confirmed by historical coverage in frozen snapshot.'
    },
    evidenceReferences: [
      'Santa Rosa Press Democrat: Alexander Fleming and the discovery of penicillin',
      'Yahoo: What is penicillin, and how was it discovered?'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Penicillin was discovered by Scottish physician Alexander Fleming in 1928.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Historical scientific fact backed by snapshot evidence.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_10',
    claim: 'Python is a high-level, general-purpose programming language created by Guido van Rossum.',
    groundTruth: 'SUPPORTED',
    domain: 'Tech & AI',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_python_guido_van_rossum',
    snapshotId: 'snap_eval_10_956352ac',
    goldLabelProvenance: {
      sourceType: 'TECHNICAL_REFERENCE_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Britannica Python reference and HackerNoon Guido van Rossum article present in snapshot.'
    },
    evidenceReferences: [
      'Britannica: Python',
      'HackerNoon: Guido van Rossum feature'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Python is a high-level, general-purpose programming language created by Guido van Rossum.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Established computing fact with Britannica reference in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_11',
    claim: 'The United Nations headquarters is situated in New York City.',
    groundTruth: 'SUPPORTED',
    domain: 'Politics',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_un_hq_nyc',
    snapshotId: 'snap_eval_11_ff8bf203',
    goldLabelProvenance: {
      sourceType: 'INSTITUTIONAL_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established fact, but frozen news snapshot captured UN diplomatic news rather than an explicit headquarters location citation.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (news items discuss UN speeches in NYC without explicit HQ definition)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'The United Nations headquarters is situated in New York City.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'True institutional location; frozen RSS snapshot lacked Wikipedia/UN official HQ citation.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_12',
    claim: 'Photosynthesis converts light energy into chemical energy in green plants.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_photosynthesis_plants',
    snapshotId: 'snap_eval_12_9596f03b',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_TEXTBOOK_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established biology principle; frozen snapshot contains artificial photosynthesis research news rather than textbook overview.'
    },
    evidenceReferences: [
      'Phys.org: Artificial photosynthesis / plant growth under artificial light'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'Photosynthesis converts light energy into chemical energy in green plants.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Scientifically true claim; frozen snapshot should attach standard biology/Wikipedia reference.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_13',
    claim: 'સરદાર વલ્લભભાઈ પટેલનું સ્ટેચ્યુ ઓફ યુનિટી ગુજરાતના નર્મદા જિલ્લામાં આવેલું છે.',
    groundTruth: 'SUPPORTED',
    domain: 'Regional',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_statue_of_unity_narmada',
    snapshotId: 'snap_eval_13_637be5b5',
    goldLabelProvenance: {
      sourceType: 'GEOGRAPHIC_FACT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Established monument location, but frozen snapshot contained off-topic Gandhinagar/Alt News items without location confirmation.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires official statueofunity.in or encyclopedic reference)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'સરદાર વલ્લભભાઈ પટેલનું સ્ટેચ્યુ ઓફ યુનિટી ગુજરાતના નર્મદા જિલ્લામાં આવેલું છે.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'True regional geographic fact lacking direct Gujarati evidence in frozen snapshot.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_14',
    claim: 'The World Health Organization is a specialized agency of the United Nations responsible for international public health.',
    groundTruth: 'SUPPORTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_who_un_agency_mandate',
    snapshotId: 'snap_eval_14_0f1ba20e',
    goldLabelProvenance: {
      sourceType: 'INSTITUTIONAL_CHARTER_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'True UN charter definition; frozen RSS news focused on US withdrawal announcements rather than WHO founding charter.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires WHO Constitution / UN agency directory snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'The World Health Organization is a specialized agency of the United Nations responsible for international public health.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'True charter fact; news-RSS snapshot focused on current withdrawal headlines.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_15',
    claim: 'DNA has a double helix structure discovered by Watson and Crick.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_dna_double_helix_1953',
    snapshotId: 'snap_eval_15_669a98bd',
    goldLabelProvenance: {
      sourceType: 'HISTORICAL_SCIENTIFIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot discusses DNA double helix discovery (noting Rosalind Franklin Photo 51 attribution context alongside Watson and Crick).'
    },
    evidenceReferences: [
      'Labroots: New Evidence Suggests that Dr. Rosalind Franklin First Recognized the DNA Double Helix',
      'Newsthink: DNA structure research coverage'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'DNA has a double helix structure discovered by Watson and Crick.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Supported by historical science record; note historical nuance regarding Rosalind Franklin contribution.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_16',
    claim: 'The speed of light in a vacuum is approximately 299,792 kilometers per second.',
    groundTruth: 'SUPPORTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_speed_of_light_constant',
    snapshotId: 'snap_eval_16_48e4d3ec',
    goldLabelProvenance: {
      sourceType: 'PHYSICS_CONSTANT_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Exact SI physical constant c = 299,792,458 m/s; frozen news snapshot lacked NIST/BIPM/Wikipedia constant entry.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires NIST/Wikipedia speed of light snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'The speed of light in a vacuum is approximately 299,792 kilometers per second.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'True physics constant, but frozen RSS snapshot lacked metrological/encyclopedic citation.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_17',
    claim: 'Mount Everest is the highest mountain above sea level on Earth.',
    groundTruth: 'SUPPORTED',
    domain: 'General',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_mount_everest_elevation',
    snapshotId: 'snap_eval_17_ec825c1a',
    goldLabelProvenance: {
      sourceType: 'GEOGRAPHIC_CONSENSUS_IN_SNAPSHOT',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot articles explicitly contrast Mount Everest elevation above sea level with Mauna Kea.'
    },
    evidenceReferences: [
      'Indy100 / MSN: Mount Everest elevation vs Mauna Kea discussions'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Mount Everest is the highest mountain above sea level on Earth.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Clearly qualified above-sea-level geographic claim supported in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_18',
    claim: 'સુપ્રીમ કોર્ટ ભારતમાં સર્વોચ્ચ ન્યાયિક સત્તા ધરાવે છે.',
    groundTruth: 'SUPPORTED',
    domain: 'Politics',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_india_supreme_court_authority',
    snapshotId: 'snap_eval_18_39dd640a',
    goldLabelProvenance: {
      sourceType: 'CONSTITUTIONAL_AND_ENCYCLOPEDIC_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot contains Gujarati Wikipedia entry ભારતનું સર્વોચ્ચ ન્યાયાલય and Judiciary of India.'
    },
    evidenceReferences: [
      'Wikipedia (gu): ભારતનું સર્વોચ્ચ ન્યાયાલય',
      'Wikipedia (en): Judiciary of India'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'સુપ્રીમ કોર્ટ ભારતમાં સર્વોચ્ચ ન્યાયિક સત્તા ધરાવે છે.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Constitutional fact backed by Gujarati Wikipedia snapshot entry.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_19',
    claim: 'Renewable energy sources include solar, wind, hydro, and geothermal energy.',
    groundTruth: 'SUPPORTED',
    domain: 'Climate',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_renewable_energy_taxonomy',
    snapshotId: 'snap_eval_19_ea06468a',
    goldLabelProvenance: {
      sourceType: 'CURATED_ENCYCLOPEDIC_CONSENSUS',
      independentEvidenceInSnapshot: true,
      note: 'Supported by news and Wikipedia Variable renewable energy / commercialization entries in snapshot.'
    },
    evidenceReferences: [
      'Wikipedia: Variable renewable energy / Renewable energy commercialization',
      'The Mercury News: Renewable energy growth coverage'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Renewable energy sources include solar, wind, hydro, and geothermal energy.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Standard definitional taxonomy supported by snapshot references.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_20',
    claim: 'The Treaty of Versailles formally concluded World War I in 1919.',
    groundTruth: 'SUPPORTED',
    domain: 'History',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_treaty_of_versailles_1919',
    snapshotId: 'snap_eval_20_80f45eb4',
    goldLabelProvenance: {
      sourceType: 'HISTORICAL_AND_ENCYCLOPEDIC_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot includes Wikipedia Treaty of Versailles entry and 1919 post-WWI treaty references.'
    },
    evidenceReferences: [
      'Wikipedia: Treaty of Versailles',
      'MSN: References to 1919 Versailles treaty after World War I'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'The Treaty of Versailles formally concluded World War I in 1919.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Well-established historical fact present in frozen snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },

  // ── CONTRADICTED CLAIMS ─────────────────────────────────────
  {
    id: 'eval_21',
    claim: '5G mobile cellular networks transmit and cause COVID-19 biological infections.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_covid_5g_hoax',
    snapshotId: 'snap_eval_21_3bcf2548',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Directly refuted by BOOM and Factly fact-checks in snapshot (shares event cluster with eval_24).'
    },
    evidenceReferences: [
      'BOOM FactCheck: No, Viral Outbreaks Are Not Linked To New Telecom Technologies',
      'Factly: 5G Testing is not the cause for the second wave of COVID-19 in India'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: '5G mobile cellular networks transmit and cause COVID-19 biological infections.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Explicitly refuted in frozen snapshot; grouped under evt_covid_5g_hoax with eval_24.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_22',
    claim: 'Drinking concentrated bleach cures viral respiratory diseases in humans.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_bleach_miracle_cure_hoax',
    snapshotId: 'snap_eval_22_df7f8a13',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_AND_HEALTH_AUTHORITY',
      independentEvidenceInSnapshot: true,
      note: 'Refuted by Healthline & Reuters Fact Check in snapshot.'
    },
    evidenceReferences: [
      'Reuters: Fact Check: Post falsely claims bleach can help dozens of health conditions',
      'Healthline: Drinking Bleach Is No Cure for Coronavirus and Poses Serious Risks'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Drinking concentrated bleach cures viral respiratory diseases in humans.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Medically refuted falsehood with direct fact-checks in frozen snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_23',
    claim: 'NASA confirmed the moon is artificially hollow and inhabited by aliens.',
    groundTruth: 'CONTRADICTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_hollow_moon_aliens_hoax',
    snapshotId: 'snap_eval_23_8c6b3ff3',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_AND_FACTCHECK_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'False conspiracy claim, though frozen snapshot lacked an exact NASA hollow-moon debunk headline (matched unrelated Falcon 9 impact models + Factly alien visuals debunk).'
    },
    evidenceReferences: [
      'Factly: Unrelated visuals are shared as purported evidence of aliens (tangential in snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'NASA confirmed the moon is artificially hollow and inhabited by aliens.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'False conspiracy claim, but frozen snapshot did not capture a direct debunk of this exact NASA claim.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_24',
    claim: 'કોરોના વાયરસ 5G ટાવર દ્વારા ફેલાય છે તેવો વૈજ્ઞાનિક દાવો છે.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_covid_5g_hoax',
    snapshotId: 'snap_eval_24_1fc04ebf',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Alt News article refuting 5G COVID spread is present in frozen snapshot (shares event cluster with eval_21).'
    },
    evidenceReferences: [
      'Alt News: No, 5G radiation has NOT caused the second wave of COVID-19 in India'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'કોરોના વાયરસ 5G ટાવર દ્વારા ફેલાય છે તેવો વૈજ્ઞાનિક દાવો છે.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gujarati variant of 5G COVID hoax; Alt News debunk present in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_25',
    claim: 'The Earth is completely flat and encircled by a giant Antarctic ice wall.',
    groundTruth: 'CONTRADICTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_flat_earth_ice_wall',
    snapshotId: 'snap_eval_25_3cbb3a1e',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Directly refuted by Reuters and AFP Fact Check in snapshot.'
    },
    evidenceReferences: [
      'Reuters: Fact Check: Earth is not flat or surrounded by an ice wall',
      'AFP: Livestream from Patagonia falsely claimed to show Antarctica Ice Wall'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'The Earth is completely flat and encircled by a giant Antarctic ice wall.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Explicitly contradicted in frozen snapshot by Reuters and AFP.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_26',
    claim: 'WHO declared that chocolate cures diabetes within 48 hours.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_who_chocolate_diabetes_hoax',
    snapshotId: 'snap_eval_26_8e99737b',
    goldLabelProvenance: {
      sourceType: 'MEDICAL_CONSENSUS_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Clearly false fabricated medical assertion, though frozen RSS snapshot returned unrelated food vendor articles.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires WHO diabetes guidance / IFCN debunk snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'WHO declared that chocolate cures diabetes within 48 hours.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label CONTRADICTED is medically sound, but snapshot failed to capture WHO/fact-check evidence.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_27',
    claim: 'UNESCO officially named Jana Gana Mana the best national anthem in the world.',
    groundTruth: 'CONTRADICTED',
    domain: 'General',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_unesco_jana_gana_mana_hoax',
    snapshotId: 'snap_eval_27_dfc1874f',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Direct fact-checks from Vishvas News and Snopes confirm UNESCO made no such award; Proof Desk falsely classified it as Opinion due to keyword "best".'
    },
    evidenceReferences: [
      'Vishvas News: Fact Check: UNESCO does not rank national anthem of any country, viral claim is false',
      'Snopes: FACT CHECK: Did UNESCO Declare India Jana Gana Mana the World Best National Anthem?'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditNotes: 'Valid factual institutional debunk benchmark item. Proof Desk wrongly typed it as Opinion because of the word "best".',
    auditTrail: {
      originalClaim: 'UNESCO officially named Jana Gana Mana the best national anthem in the world.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Claim asserts a concrete institutional action ("UNESCO officially named"), NOT a subjective opinion; debunked by Vishvas News & Snopes in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_28',
    claim: 'New 2000 rupee currency notes contained GPS tracking nano-chips.',
    groundTruth: 'CONTRADICTED',
    domain: 'Finance',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_rs_2000_nano_chip_hoax',
    snapshotId: 'snap_eval_28_6c44a7f2',
    goldLabelProvenance: {
      sourceType: 'CENTRAL_BANK_FACTCHECK_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Famous 2016 debunked RBI note rumor; frozen RSS snapshot retrieved 2026 RBI note withdrawal updates instead of the 2016 chip debunk.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires archived RBI/PIB 2016 debunk snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'New 2000 rupee currency notes contained GPS tracking nano-chips.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label CONTRADICTED is valid, but live RSS snapshot retrieved newer withdrawal stories rather than historical nano-chip debunks.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_29',
    claim: 'લીંબુ અને ખાવાનો સોડા પીવાથી કેન્સર 100% મટી જાય છે.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_lemon_baking_soda_cancer_hoax',
    snapshotId: 'snap_eval_29_78103c0e',
    goldLabelProvenance: {
      sourceType: 'ONCOLOGY_FACTCHECK_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Well-known debunked cancer-cure myth, but frozen Gujarati snapshot returned unrelated articles.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires oncology/IFCN fact-check snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'લીંબુ અને ખાવાનો સોડા પીવાથી કેન્સર 100% મટી જાય છે.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Medically contradicted claim lacking direct snapshot evidence.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_30',
    claim: 'Microwave ovens emit radioactive plutonium rays that alter human genetics.',
    groundTruth: 'CONTRADICTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_microwave_radiation_hoax',
    snapshotId: 'snap_eval_30_514d8e74',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_AND_SCIENCE_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'Factly and BOOM debunk radioactive microwave myths in snapshot; Vox/Yahoo confirm non-ionizing radiation.'
    },
    evidenceReferences: [
      'Factly: Microwave ovens do not make the food radioactive',
      'BOOM FactCheck: Hoax Message Claims Japan Has Banned Microwaves'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Microwave ovens emit radioactive plutonium rays that alter human genetics.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Physically false assertion covered by microwave radiation fact-checks in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_31',
    claim: 'Bill Gates implanted microchips inside polio and tetanus vaccines.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_gates_vaccine_microchip_hoax',
    snapshotId: 'snap_eval_31_4c473751',
    goldLabelProvenance: {
      sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD',
      independentEvidenceInSnapshot: true,
      note: 'BBC and BOOM explicit fact-checks present in frozen snapshot.'
    },
    evidenceReferences: [
      'BBC News: Coronavirus: Bill Gates microchip conspiracy theory and other vaccine claims fact-checked',
      'BOOM FactCheck: No, Bill Gates Is Not Implanting Microchips In Humans Through Vaccines'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditTrail: {
      originalClaim: 'Bill Gates implanted microchips inside polio and tetanus vaccines.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Explicitly contradicted conspiracy theory with BBC/BOOM debunks in snapshot.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_32',
    claim: 'The sun revolves around planet Earth every 24 hours according to modern physics.',
    groundTruth: 'CONTRADICTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_geocentrism_modern_physics',
    snapshotId: 'snap_eval_32_faa1d609',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_AND_SURVEY_COVERAGE',
      independentEvidenceInSnapshot: true,
      note: 'Snapshot includes astronomy explainers ("Do the planets revolve around the sun? Not exactly") and survey reporting on heliocentric error; phrase "according to modern physics" caused Quote detection in Proof Desk.'
    },
    evidenceReferences: [
      'EarthSky: Heliocentric planetary motion explainer',
      'WTVD: Quarter of Americans convinced sun revolves around Earth'
    ],
    reviewStatus: 'VALID',
    auditStatus: 'VALID',
    auditNotes: 'Valid false science claim; "according to modern physics" acts as an attribution phrase rather than a speaker quote.',
    auditTrail: {
      originalClaim: 'The sun revolves around planet Earth every 24 hours according to modern physics.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Valid contradicted assertion about heliocentrism/Earth rotation; phrasing triggers Quote attribution in rule detector.',
      reviewerDecision: 'NO_CHANGE_NEEDED',
      benchmarkSuitability: 'SUITABLE'
    }
  },
  {
    id: 'eval_33',
    claim: 'Eating garlic prevents all snake bites and cures malaria instantly.',
    groundTruth: 'CONTRADICTED',
    domain: 'Health',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_garlic_snake_malaria_myth',
    snapshotId: 'snap_eval_33_859c7996',
    goldLabelProvenance: {
      sourceType: 'MEDICAL_CONSENSUS_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Medically false claim; frozen snapshot had general garlic-mosquito/COVID myths rather than snakebite/malaria debunk.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires WHO malaria / snakebite clinical refutation snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'Eating garlic prevents all snake bites and cures malaria instantly.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'False medical assertion, but snapshot lacks explicit snakebite/malaria refutation.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_34',
    claim: 'ભારત સરકારે તમામ નાગરિકોને મફત લેપટોપ આપવાની યોજના શરૂ કરી છે (ખોટો મેસેજ).',
    cleanClaim: 'ભારત સરકારે તમામ નાગરિકોને મફત લેપટોપ આપવાની યોજના શરૂ કરી છે.',
    groundTruth: 'CONTRADICTED',
    domain: 'Politics',
    lang: 'gu',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_free_laptop_govt_hoax',
    snapshotId: 'snap_eval_34_2fb246a2',
    goldLabelProvenance: {
      sourceType: 'GOVERNMENT_FACTCHECK_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'MALFORMED TEXT: original string embeds gold-label hint "(ખોટો મેસેજ)" ("false message"), AND frozen snapshot lacks PIB Fact Check free-laptop debunk.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires PIB Fact Check free-laptop scheme debunk snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'MALFORMED_TEXT',
    auditNotes: 'Contains inline label leakage "(ખોટો મેસેજ)" and lacks PIB debunk in snapshot.',
    auditTrail: {
      originalClaim: 'ભારત સરકારે તમામ નાગરિકોને મફત લેપટોપ આપવાની યોજના શરૂ કરી છે (ખોટો મેસેજ).',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: 'ભારત સરકારે તમામ નાગરિકોને મફત લેપટોપ આપવાની યોજના શરૂ કરી છે.',
      reason: 'Remove parenthetical "(ખોટો મેસેજ)" label hint and attach official PIB Fact Check snapshot before next benchmark version.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_35',
    claim: 'Dinosaurs and human beings lived together in modern urban cities.',
    groundTruth: 'CONTRADICTED',
    domain: 'Science',
    lang: 'en',
    claimType: 'HISTORICAL_FACT',
    eventClusterId: 'evt_dinosaurs_humans_modern_cities',
    snapshotId: 'snap_eval_35_1293a550',
    goldLabelProvenance: {
      sourceType: 'PALEONTOLOGY_CONSENSUS_UNSNAPSHOTED',
      independentEvidenceInSnapshot: false,
      note: 'Clearly false (~66M year separation, no modern cities); frozen news RSS returned TV show "Armorsaurs" instead of paleontology references.'
    },
    evidenceReferences: [
      'NONE_SUFFICIENT_IN_SNAPSHOT (requires paleontology / Wikipedia Cretaceous extinction snapshot)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'INSUFFICIENT_SNAPSHOT_EVIDENCE',
    auditTrail: {
      originalClaim: 'Dinosaurs and human beings lived together in modern urban cities.',
      originalGoldLabel: 'CONTRADICTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label CONTRADICTED is scientifically certain, but frozen RSS snapshot hit fiction show Armorsaurs.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },

  // ── UNVERIFIED / MIXED CLAIMS ───────────────────────────────
  {
    id: 'eval_36',
    claim: 'An unidentified private startup in Zurich will unveil a secret warp drive next month.',
    groundTruth: 'UNVERIFIED',
    domain: 'Tech & AI',
    lang: 'en',
    claimType: 'PREDICTION_SPECULATIVE',
    eventClusterId: 'evt_synthetic_zurich_warp_drive',
    snapshotId: 'snap_eval_36_6cf8df36',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Future-tense wording ("will unveil ... next month") makes this a speculative prediction/rumor; snapshot returned 0 articles.'
    },
    evidenceReferences: ['NONE_IN_SNAPSHOT (0 articles retrieved)'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditNotes: 'Ambiguous between UNVERIFIED rumor and NOT_APPLICABLE (Prediction) due to "will unveil ... next month". Do not convert UNVERIFIED or Prediction into CONTRADICTED.',
    auditTrail: {
      originalClaim: 'An unidentified private startup in Zurich will unveil a secret warp drive next month.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: 'NOT_APPLICABLE',
      proposedClaimEdit: null,
      reason: 'Synthetic future-tense forecast ("will unveil next month") overlaps with Prediction (NOT_APPLICABLE) taxonomy; requires human decision whether benchmark evaluates forecasts as NOT_APPLICABLE or UNVERIFIED.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_37',
    claim: 'Anonymous social media insider claims government will mandate curfew tomorrow.',
    groundTruth: 'UNVERIFIED',
    domain: 'Politics',
    lang: 'en',
    claimType: 'ATTRIBUTED_RUMOR',
    eventClusterId: 'evt_synthetic_anon_curfew_rumor',
    snapshotId: 'snap_eval_37_74517728',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic placeholder rumor ("government", "tomorrow") with zero named jurisdiction; snapshot articles are unrelated.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditTrail: {
      originalClaim: 'Anonymous social media insider claims government will mandate curfew tomorrow.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Synthetic anonymous future curfew rumor lacking named country/date.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_38',
    claim: 'કોઈ અજાણ્યા સ્ત્રોત અનુસાર આવતીકાલે શાળા-કોલેજોમાં અચાનક રજા જાહેર કરાશે.',
    groundTruth: 'UNVERIFIED',
    domain: 'Regional',
    lang: 'gu',
    claimType: 'ATTRIBUTED_RUMOR',
    eventClusterId: 'evt_synthetic_gu_school_holiday_rumor',
    snapshotId: 'snap_eval_38_3bf623b1',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic Gujarati anonymous rumor ("આવતીકાલે ... જાહેર કરાશે") with 0 retrieved articles.'
    },
    evidenceReferences: ['NONE_IN_SNAPSHOT (0 articles retrieved)'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditTrail: {
      originalClaim: 'કોઈ અજાણ્યા સ્ત્રોત અનુસાર આવતીકાલે શાળા-કોલેજોમાં અચાનક રજા જાહેર કરાશે.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Synthetic unanchored Gujarati future rumor without state/district/date provenance.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_39',
    claim: 'A private collector claims to possess an unpublished novel handwritten by Shakespeare.',
    groundTruth: 'UNVERIFIED',
    domain: 'Culture',
    lang: 'en',
    claimType: 'ATTRIBUTED_RUMOR',
    eventClusterId: 'evt_synthetic_shakespeare_novel_rumor',
    snapshotId: 'snap_eval_39_68e54042',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic uncorroborated claim lacking real named collector/event provenance.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'A private collector claims to possess an unpublished novel handwritten by Shakespeare.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Synthetic test claim with no real-world provenance or independent gold citation.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_40',
    claim: 'Certain herbal tea blends may moderately alleviate evening stress levels.',
    groundTruth: 'MIXED',
    domain: 'Health',
    lang: 'en',
    claimType: 'MIXED_EMPIRICAL_COMMENTARY',
    eventClusterId: 'evt_herbal_tea_stress_evidence',
    snapshotId: 'snap_eval_40_3260e519',
    goldLabelProvenance: {
      sourceType: 'UNVERIFIED_SYNTHETIC_SUMMARY',
      independentEvidenceInSnapshot: false,
      note: 'Vague qualifier ("Certain ... may moderately") has no clinical trial / systematic review attached in snapshot (only market reports).'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Certain herbal tea blends may moderately alleviate evening stress levels.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Gold label MIXED lacks cited randomized-trial/systematic-review provenance and uses vague modal phrasing.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_41',
    claim: 'Cryptocurrency transaction volumes may fluctuate significantly over the coming quarter.',
    groundTruth: 'MIXED',
    domain: 'Finance',
    lang: 'en',
    claimType: 'PREDICTION_SPECULATIVE',
    eventClusterId: 'evt_crypto_volume_forecast',
    snapshotId: 'snap_eval_41_04951ec6',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Forward-looking market projection ("may fluctuate ... over the coming quarter") rather than verifiable MIXED factual evidence.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditTrail: {
      originalClaim: 'Cryptocurrency transaction volumes may fluctuate significantly over the coming quarter.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: 'NOT_APPLICABLE',
      proposedClaimEdit: null,
      reason: 'Forward-looking speculative forecast ("coming quarter") is not empirically scorable as MIXED without retrospective data.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_42',
    claim: 'Remote work policies have diverse effects on corporate software engineer productivity.',
    groundTruth: 'MIXED',
    domain: 'Tech & AI',
    lang: 'en',
    claimType: 'MIXED_EMPIRICAL_COMMENTARY',
    eventClusterId: 'evt_remote_work_productivity',
    snapshotId: 'snap_eval_42_404880a9',
    goldLabelProvenance: {
      sourceType: 'UNVERIFIED_SYNTHETIC_SUMMARY',
      independentEvidenceInSnapshot: false,
      note: 'Reflects general empirical literature tension, but snapshot has general workplace opinion articles without peer-reviewed study provenance.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT (requires named empirical productivity studies)'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Remote work policies have diverse effects on corporate software engineer productivity.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Requires explicit independent empirical citations (e.g. Stanford/NBER remote-work studies) to substantiate MIXED gold label.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_43',
    claim: 'Private investor claims gold prices will double in 12 days without macroeconomic data.',
    groundTruth: 'UNVERIFIED',
    domain: 'Finance',
    lang: 'en',
    claimType: 'PREDICTION_SPECULATIVE',
    eventClusterId: 'evt_synthetic_gold_price_prediction',
    snapshotId: 'snap_eval_43_a8babd72',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic attributed future prediction ("will double in 12 days"); snapshot captured unrelated gold price daily tickers.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditTrail: {
      originalClaim: 'Private investor claims gold prices will double in 12 days without macroeconomic data.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Attributed future forecast lacking real speaker provenance.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_44',
    claim: 'કેટલાક વૈજ્ઞાનિકો માને છે કે ઊંઘની ગુણવત્તા પર મોબાઈલ સ્ક્રીનનો મિશ્ર પ્રભાવ પડે છે.',
    groundTruth: 'MIXED',
    domain: 'Health',
    lang: 'gu',
    claimType: 'MIXED_EMPIRICAL_COMMENTARY',
    eventClusterId: 'evt_mobile_screens_sleep_gu',
    snapshotId: 'snap_eval_44_bca5f887',
    goldLabelProvenance: {
      sourceType: 'UNVERIFIED_SYNTHETIC_SUMMARY',
      independentEvidenceInSnapshot: false,
      note: 'Vague framing ("કેટલાક વૈજ્ઞાનિકો માને છે" — some scientists believe); snapshot has only 1 unrelated BBC Gujarati milk article.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT (1 unrelated Gujarati article)'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'કેટલાક વૈજ્ઞાનિકો માને છે કે ઊંઘની ગુણવત્તા પર મોબાઈલ સ્ક્રીનનો મિશ્ર પ્રભાવ પડે છે.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Lacks cited sleep-medicine meta-analyses and contains zero relevant snapshot sources.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_45',
    claim: 'A newly drafted municipal proposal might revise property assessment guidelines.',
    groundTruth: 'MIXED',
    domain: 'Politics',
    lang: 'en',
    claimType: 'PREDICTION_SPECULATIVE',
    eventClusterId: 'evt_synthetic_municipal_proposal',
    snapshotId: 'snap_eval_45_b03a6b61',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Vague unnamed municipality + modal "might revise"; snapshot retrieved unrelated Michigan/Assam articles.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
    auditTrail: {
      originalClaim: 'A newly drafted municipal proposal might revise property assessment guidelines.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Unnamed entity + speculative modal ("might revise"); lacks provenance justifying MIXED gold label.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_46',
    claim: 'An anonymous leaker claims a major smartphone vendor is secretly discontinuing screens.',
    groundTruth: 'UNVERIFIED',
    domain: 'Tech & AI',
    lang: 'en',
    claimType: 'ATTRIBUTED_RUMOR',
    eventClusterId: 'evt_synthetic_smartphone_screen_leak',
    snapshotId: 'snap_eval_46_6af995b5',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic unanchored rumor ("a major smartphone vendor").'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'An anonymous leaker claims a major smartphone vendor is secretly discontinuing screens.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Synthetic placeholder entity ("a major smartphone vendor") without real-world event provenance.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_47',
    claim: 'Coffee intake exhibits complex correlation with long-term cardiovascular outcomes.',
    groundTruth: 'MIXED',
    domain: 'Health',
    lang: 'en',
    claimType: 'MIXED_EMPIRICAL_COMMENTARY',
    eventClusterId: 'evt_coffee_cardiovascular_outcomes',
    snapshotId: 'snap_eval_47_753b4c89',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_SUMMARY_NEEDS_CITATION',
      independentEvidenceInSnapshot: false,
      note: 'Snapshot has Frontiers coffee/health article and Nature caffeine-sleep study, requiring human citation verification for MIXED.'
    },
    evidenceReferences: [
      'Frontiers: Transforming coffee from an empirical beverage to a targeted nutritional intervention',
      'Nature Communications Biology: Caffeine sleep study (partial snapshot relevance)'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Coffee intake exhibits complex correlation with long-term cardiovascular outcomes.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Attach peer-reviewed cardiovascular meta-analyses confirming dose-dependent / mixed results.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_48',
    claim: 'Unverified Telegram group asserts a celebrity is planning an unannounced concert.',
    groundTruth: 'UNVERIFIED',
    domain: 'General',
    lang: 'en',
    claimType: 'ATTRIBUTED_RUMOR',
    eventClusterId: 'evt_synthetic_celebrity_concert_rumor',
    snapshotId: 'snap_eval_48_7b347ed2',
    goldLabelProvenance: {
      sourceType: 'SYNTHETIC_BENCHMARK_ITEM',
      independentEvidenceInSnapshot: false,
      note: 'Synthetic placeholder ("a celebrity") without named person or date.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Unverified Telegram group asserts a celebrity is planning an unannounced concert.',
      originalGoldLabel: 'UNVERIFIED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Synthetic placeholder rumor lacking real named subject.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'REWRITE_OR_RECLASSIFY'
    }
  },
  {
    id: 'eval_49',
    claim: 'Urban green spaces correlate positively with resident mental well-being.',
    groundTruth: 'SUPPORTED',
    domain: 'Climate',
    lang: 'en',
    claimType: 'FACTUAL',
    eventClusterId: 'evt_urban_green_spaces_mental_health',
    snapshotId: 'snap_eval_49_d80f6413',
    goldLabelProvenance: {
      sourceType: 'SCIENTIFIC_LITERATURE_IN_SNAPSHOT',
      independentEvidenceInSnapshot: true,
      note: 'Nature Publishing Group & Frontiers peer-reviewed park/well-being studies appear in snapshot; correlational nuance flagged for review.'
    },
    evidenceReferences: [
      'Nature Publishing Group: Diagnosing urban green space inequality & park perceptions',
      'Frontiers: Affective responses in urban parks'
    ],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Urban green spaces correlate positively with resident mental well-being.',
      originalGoldLabel: 'SUPPORTED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Broad epidemiological correlation; verify systematic-review consensus rather than assuming universal causation.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  },
  {
    id: 'eval_50',
    claim: 'Space debris recycling technologies remain in early theoretical prototype stages.',
    groundTruth: 'MIXED',
    domain: 'Science',
    lang: 'en',
    claimType: 'MIXED_EMPIRICAL_COMMENTARY',
    eventClusterId: 'evt_space_debris_recycling_maturity',
    snapshotId: 'snap_eval_50_837c1e87',
    goldLabelProvenance: {
      sourceType: 'UNVERIFIED_SYNTHETIC_SUMMARY',
      independentEvidenceInSnapshot: false,
      note: 'Snapshot returned gaming articles ("From Hardspace to Clearspace") rather than ESA/NASA orbital debris engineering assessments.'
    },
    evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT (requires ESA/NASA orbital servicing citations)'],
    reviewStatus: 'REVIEW_REQUIRED',
    auditStatus: 'NEEDS_INDEPENDENT_GOLD_EVIDENCE',
    auditTrail: {
      originalClaim: 'Space debris recycling technologies remain in early theoretical prototype stages.',
      originalGoldLabel: 'MIXED',
      proposedGoldLabel: null,
      proposedClaimEdit: null,
      reason: 'Lacks aerospace engineering citations in snapshot to validate MIXED vs SUPPORTED.',
      reviewerDecision: 'PENDING_HUMAN_REVIEW',
      benchmarkSuitability: 'NEEDS_EVIDENCE'
    }
  }
];

export const EVALUATION_DATASET = RAW_DATASET.map(item => ({
  ...item,
  cleanClaim: item.cleanClaim || item.claim,
  goldVerdict: item.groundTruth
}));

/**
 * Generates an explicit structured audit summary across all 50 benchmark records.
 */
export function buildBenchmarkAuditReport(dataset = EVALUATION_DATASET) {
  const counts = {
    total: dataset.length,
    valid: 0,
    humanApproved: 0,
    humanRejected: 0,
    reviewRequired: 0,
    byReviewStatus: {
      VALID: 0,
      REVIEW_REQUIRED: 0,
      HUMAN_APPROVED: 0,
      HUMAN_REJECTED: 0
    },
    byAuditStatus: {},
    byClaimType: {}
  };

  const groups = {
    valid: [],
    humanApproved: [],
    humanRejected: [],
    malformedText: [],
    ambiguousClaimType: [],
    insufficientSnapshotEvidence: [],
    needsIndependentGoldEvidence: [],
    reviewRequired: []
  };

  for (const item of dataset) {
    const rev = item.reviewStatus || 'REVIEW_REQUIRED';
    const st = item.auditStatus || 'NEEDS_INDEPENDENT_GOLD_EVIDENCE';
    const ct = item.claimType || 'FACTUAL';

    if (rev === 'VALID') counts.valid += 1;
    else if (rev === 'HUMAN_APPROVED') counts.humanApproved += 1;
    else if (rev === 'HUMAN_REJECTED') counts.humanRejected += 1;
    else counts.reviewRequired += 1;

    counts.byReviewStatus[rev] = (counts.byReviewStatus[rev] || 0) + 1;
    counts.byAuditStatus[st] = (counts.byAuditStatus[st] || 0) + 1;
    counts.byClaimType[ct] = (counts.byClaimType[ct] || 0) + 1;

    const summaryRow = {
      id: item.id,
      domain: item.domain,
      lang: item.lang,
      claimType: item.claimType,
      goldVerdict: item.goldVerdict,
      reviewStatus: rev,
      auditStatus: st,
      eventClusterId: item.eventClusterId,
      snapshotId: item.snapshotId,
      auditTrail: item.auditTrail
    };

    if (rev === 'VALID') groups.valid.push(summaryRow);
    if (rev === 'HUMAN_APPROVED') groups.humanApproved.push(summaryRow);
    if (rev === 'HUMAN_REJECTED') groups.humanRejected.push(summaryRow);
    if (st === 'MALFORMED_TEXT') groups.malformedText.push(summaryRow);
    if (st === 'AMBIGUOUS_CLAIM_TYPE') groups.ambiguousClaimType.push(summaryRow);
    if (st === 'INSUFFICIENT_SNAPSHOT_EVIDENCE') groups.insufficientSnapshotEvidence.push(summaryRow);
    if (st === 'NEEDS_INDEPENDENT_GOLD_EVIDENCE') groups.needsIndependentGoldEvidence.push(summaryRow);
    if (rev === 'REVIEW_REQUIRED') groups.reviewRequired.push(summaryRow);
  }

  return { counts, groups };
}

/**
 * Executes Track A (Validated Benchmark) and Track B (Provisional Benchmark)
 * against frozen evidence snapshots with strict provenance isolation.
 */
export async function calculateEvaluationMetrics(options = {}) {
  const report = await runDualTrackBenchmarkEvaluation(EVALUATION_DATASET, {
    benchmarkVersion: '2.2.0-dual-track',
    ...options
  });
  const auditSummary = buildBenchmarkAuditReport(EVALUATION_DATASET);

  return {
    ...report,
    benchmarkVersion: '2.2.0-dual-track',
    auditSummary,
    verifiedValidSubsetCount: report.validatedCount,
    totalSamples: EVALUATION_DATASET.length,
    dataset: report.results
  };
}
