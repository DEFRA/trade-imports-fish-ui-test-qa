@inspector
Feature: Consignment details

  # FISB-16: the consolidated consignment details page. Expected values are the inspector frontend's
  # seeded Grimsby consignments, agreed with QA as the source until the prototype is available.
  # The Actions section is covered by the FISB-17 features.

  # FISB-16 AC1 (CD-01)
  Scenario: Selecting a consignment on the dashboard shows its summary information
    Given I am signed in to the inspector service as "Mark Baker"
    And I am on the inspector dashboard
    When I search the "Active" tab for "GB-IUU-2026-11002"
    And I open notification "GB-IUU-2026-11002" from the "Active" results and record the response date
    Then notification "GB-IUU-2026-11002" is open
    And the consignment status is "Requires document check"
    And the consignment arrival timing is "Overdue by 1 day"
    And the consignment risk tags are:
      | Weight Mismatch              |
      | Missing Evidence             |
      | Importer Declaration Missing |
    And the consignment summary cards are:
      | Estimated arrival |
      | Importer          |
      | Declared weight   |
      | Vessel            |
      | Exporting country |
    And the consignment arrives -1 days from the response date at "9:00am" at port "Grimsby"
    And the consignment summary shows:
      | summary           | value                                 | detail                        |
      | Importer          | New England Seafood International Ltd | EORI: GB123456789012          |
      | Declared weight   | 118,000 kg                            | Skipjack tuna, Yellowfin tuna |
      | Vessel            | PENDRUC - IMO 9741102                 | Container: MSCU2205101        |
      | Exporting country | France                                |                               |

  # FISB-16 AC1 (CD-02). Recent changes content is out of scope, so only the section and its link are checked
  Scenario: The consignment details page brings the consignment's information together
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11002"
    Then the consignment details page has these sections:
      | Recent changes              |
      | Documents insights          |
      | Commodity weight comparison |
      | Evidence                    |
    And the Recent changes section has the "View previous changes" link

  # FISB-16 AC1 (CD-03)
  Scenario: Documents insights shows provided and missing evidence with the potential risk flags
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11002"
    Then the documents insights are:
      | evidence type                   | status       | details        |
      | Catch certificates              | Provided     | CC-FR-11002-01 |
      | Processing statements           | Not provided | None supplied  |
      | Non-Manipulation Document (NMD) | Not provided | None supplied  |
      | Additional documents            | Not provided | None supplied  |
    And the documents insights warning says "Weight Reconciliation (Fail). Catch Certificate contains both Skipjack and Yellowfin tuna, and certified weight exceeds the declaration by 34,000 kg."
    And the potential risk flags are:
      | Weight Mismatch              |
      | Missing Evidence             |
      | Importer Declaration Missing |

  # FISB-16 AC1 (CD-03)
  Scenario: Documents insights shows no warning or risk flags when no risk is identified
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11021"
    Then the documents insights are:
      | evidence type                   | status   | details                                                                        |
      | Catch certificates              | Provided | CC-IS-11021-01, CC-IS-11021-02, CC-IS-11021-03, CC-IS-11021-04, CC-IS-11021-05 |
      | Processing statements           | Provided | PS-IS-11021-01, PS-IS-11021-02, PS-IS-11021-03                                 |
      | Non-Manipulation Document (NMD) | Provided | NMD-IS-11021-01, NMD-IS-11021-02                                               |
      | Additional documents            | Provided | DOC-IS-11021-01, DOC-IS-11021-02                                               |
    And the consignment risk tags are:
      | No risk identified |
    And no documents insights warning or potential risk flags are shown

  # FISB-16 AC1 (CD-04). Weights from the documents are not extracted yet, so the app shows "Not available"
  Scenario: Commodity weight comparison shows the declared weight of each commodity code
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11002"
    Then the commodity weight comparison summary is "2 commodity codes, 2 species." with total declared weight "118,000 kg"
    And the commodity weight comparison rows are:
      | Code     | Species        | Weight on declaration | Weight on CC  | Weight on PS  | Weight on NMD |
      | 030343   | Skipjack tuna  | 62,000 kg   | Not available | Not available | Not available |
      | 030343   | Total          | 62,000 kg   | Not available | Not available | Not available |
      | 03048720 | Yellowfin tuna | 56,000 kg   | Not available | Not available | Not available |
      | 03048720 | Total          | 56,000 kg   | Not available | Not available | Not available |

  # FISB-16 AC1 (CD-04)
  Scenario: Commodity weight comparison totals each commodity code across its species
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11021"
    Then the commodity weight comparison summary is "5 commodity codes, 12 species." with total declared weight "8,170 kg"
    And the commodity weight comparison rows are:
      | Code     | Species               | Weight on declaration | Weight on CC  | Weight on PS  | Weight on NMD |
      | 03024400 | Atlantic mackerel     | 1,200 kg    | Not available | Not available | Not available |
      | 03024400 | Pacific chub mackerel | 800 kg      | Not available | Not available | Not available |
      | 03024400 | Total                 | 2,000 kg    | Not available | Not available | Not available |
      | 03025419 | Argentine hake        | 1,100 kg    | Not available | Not available | Not available |
      | 03025419 | European hake         | 900 kg      | Not available | Not available | Not available |
      | 03025419 | Total                 | 2,000 kg    | Not available | Not available | Not available |
      | 03025940 | Blue ling             | 600 kg      | Not available | Not available | Not available |
      | 03025940 | Ling                  | 450 kg      | Not available | Not available | Not available |
      | 03025940 | Spanish ling          | 320 kg      | Not available | Not available | Not available |
      | 03025940 | Total                 | 1,370 kg    | Not available | Not available | Not available |
      | 03022300 | Common sole           | 1,050 kg    | Not available | Not available | Not available |
      | 03022300 | Sand sole             | 700 kg      | Not available | Not available | Not available |
      | 03022300 | Total                 | 1,750 kg    | Not available | Not available | Not available |
      | 03028115 | Catsharks, etc. nei   | 500 kg      | Not available | Not available | Not available |
      | 03028115 | Iceland catshark      | 300 kg      | Not available | Not available | Not available |
      | 03028115 | Mouse catshark        | 250 kg      | Not available | Not available | Not available |
      | 03028115 | Total                 | 1,050 kg    | Not available | Not available | Not available |

  # FISB-16 AC1, AC3 (CD-05). Other evidence types are out of scope for FISB-16
  Scenario Outline: The Evidence section links to each catch certificate of a consignment with <count> certificate(s)
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    Then the Evidence section lists "Catch certificates (<count>)" of consignment "<reference>" as the links "<certificates>"

    Examples:
      | reference         | count | certificates                                                                   |
      | GB-IUU-2026-11002 | 1     | CC-FR-11002-01                                                                 |
      | GB-IUU-2026-11021 | 5     | CC-IS-11021-01, CC-IS-11021-02, CC-IS-11021-03, CC-IS-11021-04, CC-IS-11021-05 |

  # FISB-16 AC2 (CD-06). The history content is defined by FISB-210
  Scenario: View previous changes opens the notification history of the consignment
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "GB-IUU-2026-11002"
    When I select "View previous changes" in the Recent changes section
    Then the notification history of consignment "GB-IUU-2026-11002" is displayed

  # FISB-16 AC3 (CD-07). The evidence summary content is defined by FISB-209 and checked in evidence-summary.feature
  Scenario Outline: Selecting catch certificate <certificate> opens its evidence summary
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    When I select catch certificate "<certificate>" in the Evidence section
    Then the evidence summary of catch certificate "<certificate>" for consignment "<reference>" is displayed

    Examples:
      | reference         | certificate    |
      | GB-IUU-2026-11002 | CC-FR-11002-01 |
      | GB-IUU-2026-11021 | CC-IS-11021-03 |

  # FISB-16 overview, permission-bound journey (CD-09). FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: Requesting the <page> page directly without a session redirects to sign-in
    When I request the <page> page of consignment "GB-IUU-2026-11002" directly
    Then the response redirects to sign-in

    Examples:
      | page                                                  |
      | consignment details                                   |
      | notification history                                  |
      | catch certificate CC-FR-11002-01                      |
      | original document of catch certificate CC-FR-11002-01 |

  # FISB-16 permission-bound journey (CD-11): a rejected sign-in must not leave a usable session.
  # FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: A user without the PHA role cannot open the <page> page of a consignment
    Given I am on the inspector sign in page
    When I try to sign in as "Oliver Cooper"
    Then I see a 403 forbidden error
    When I request the <page> page of consignment "GB-IUU-2026-11002" directly
    Then the response is forbidden and shows no consignment details

    Examples:
      | page                                                  |
      | consignment details                                   |
      | notification history                                  |
      | catch certificate CC-FR-11002-01                      |
      | original document of catch certificate CC-FR-11002-01 |

  # FISB-16 permission-bound journey, inspector access is limited to the PHA's port (CD-10).
  # Opening the user's own consignment afterwards shows the not-found page is caused by the port, not a broken page.
  # FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: <user> cannot open the <page> page of another port's consignment
    Given I am signed in to the inspector service as "<user>"
    When I open the <page> page of consignment "<other port reference>"
    Then the page is not found and shows no consignment details
    And I open consignment "<own reference>"

    Examples:
      | user             | page                                                  | other port reference | own reference     |
      | Mark Baker       | consignment details                                   | GB-IUU-2026-21001    | GB-IUU-2026-11002 |
      | Mark Baker       | notification history                                  | GB-IUU-2026-21001    | GB-IUU-2026-11002 |
      | Mark Baker       | catch certificate CC-FR-21001-01                      | GB-IUU-2026-21001    | GB-IUU-2026-11002 |
      | Mark Baker       | original document of catch certificate CC-FR-21001-01 | GB-IUU-2026-21001    | GB-IUU-2026-11002 |
      | Tamsin Carpenter | consignment details                                   | GB-IUU-2026-11002    | GB-IUU-2026-21001 |
      | Tamsin Carpenter | notification history                                  | GB-IUU-2026-11002    | GB-IUU-2026-21001 |
      | Tamsin Carpenter | catch certificate CC-FR-11002-01                      | GB-IUU-2026-11002    | GB-IUU-2026-21001 |
      | Tamsin Carpenter | original document of catch certificate CC-FR-11002-01 | GB-IUU-2026-11002    | GB-IUU-2026-21001 |

  # FISB-16 AC1 (CD-12): GB-IUU-2026-11003 has no arrival time
  Scenario: The estimated arrival shows the date alone when a consignment has no arrival time
    Given I am signed in to the inspector service as "Mark Baker"
    When I open consignment "GB-IUU-2026-11003" and record the response date
    Then the consignment arrives 105 days from the response date with no arrival time at port "Grimsby"
