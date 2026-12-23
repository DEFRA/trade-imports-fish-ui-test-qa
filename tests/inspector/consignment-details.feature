@inspector
Feature: Consignment details

  # FISB-16: the consolidated consignment details page. The consignments come from the backend, so the
  # scenarios use notifications submitted through the importer service for this run: {grimsby},
  # {grimsbyMulti} and {dover} (see utils/submitted-notifications.js).
  # The Actions section is covered by the FISB-17 features.
  # Scenarios tagged @fixme need data the backend does not store or return yet (risk flags, warnings,
  # evidence other than catch certificates, an arrival without a time). Playwright skips them; remove
  # the tag once the backend provides it.

  # FISB-16 AC1 (CD-01). The vessel card is commented out of the page while consignments come from
  # the backend (trade-imports-fish-inspection-fe#37), and the backend returns no risk flags yet
  Scenario: Selecting a consignment on the dashboard shows its summary information
    Given I am signed in to the inspector service as "Mark Baker"
    And I am on the inspector dashboard
    When I search the "Active" tab for "{grimsby}"
    And I open notification "{grimsby}" from the "Active" results and record the response date
    Then notification "{grimsby}" is open
    And the consignment status is "In progress"
    And the consignment arrival timing counts the days from the response date to "{grimsby:arrival date}"
    And the consignment risk tags are:
      | No risk identified |
    And the consignment summary cards are:
      | Estimated arrival |
      | Importer          |
      | Declared weight   |
      | Exporting country |
    And the consignment arrives on "{grimsby:arrival date}" at "9:30 am" at port "Grimsby"
    And the consignment summary shows:
      | summary           | value           | detail    |
      | Importer          | Alder Foods Ltd |           |
      | Declared weight   | 1,200 kg        | Rock cook |
      | Exporting country | France          |           |

  # FISB-16 AC1 (CD-02). Recent changes content is out of scope, so only the section and its link are checked.
  # The Evidence section is commented out of the page while consignments come from the backend
  # (trade-imports-fish-inspection-fe#37): catch certificates are linked from Documents insights
  Scenario: The consignment details page brings the consignment's information together
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    Then the consignment details page has these sections:
      | Recent changes              |
      | Documents insights          |
      | Commodity weight comparison |
    And the Recent changes section has the "View previous changes" link

  # FISB-16 AC1 (CD-03). The backend returns no risk flags or warnings yet
  @fixme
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

  # FISB-16 AC1 (CD-03). The importer service only uploads catch certificates, so the other evidence
  # types are not provided
  Scenario: Documents insights shows no warning or risk flags when no risk is identified
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    Then the documents insights are:
      | evidence type                   | status       | details                 |
      | Catch certificates              | Provided     | {grimsby:certificate 1} |
      | Processing statements           | Not provided | None supplied           |
      | Non-Manipulation Document (NMD) | Not provided | None supplied           |
      | Additional documents            | Not provided | None supplied           |
    And the consignment risk tags are:
      | No risk identified |
    And no documents insights warning or potential risk flags are shown

  # FISB-16 AC1 (CD-04). Weights from the documents are not extracted yet, so the app shows "Not available"
  Scenario: Commodity weight comparison shows the declared weight of each commodity code
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    Then the commodity weight comparison summary is "1 commodity code, 1 species." with total declared weight "1,200 kg"
    And the commodity weight comparison rows are:
      | Code     | Species                               | Weight on declaration | Weight on CC  | Weight on PS  | Weight on NMD |
      | 03019985 | Rock cook (Centrolabrus exoletus) ENX | 1,200 kg              | Not available | Not available | Not available |
      | 03019985 | Total                                 | 1,200 kg              | Not available | Not available | Not available |

  # FISB-16 AC1 (CD-04)
  Scenario: Commodity weight comparison totals each commodity code across its species
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsbyMulti}"
    Then the commodity weight comparison summary is "2 commodity codes, 3 species." with total declared weight "2,150 kg"
    And the commodity weight comparison rows are:
      | Code     | Species                                      | Weight on declaration | Weight on CC  | Weight on PS  | Weight on NMD |
      | 03019985 | Rock cook (Centrolabrus exoletus) ENX        | 400 kg                | Not available | Not available | Not available |
      | 03019985 | Goldsinny-wrasse (Ctenolabrus rupestris) TBR | 250 kg                | Not available | Not available | Not available |
      | 03019985 | Total                                        | 650 kg                | Not available | Not available | Not available |
      | 03021400 | Atlantic salmon (Salmo salar) SAL            | 1,500 kg              | Not available | Not available | Not available |
      | 03021400 | Total                                        | 1,500 kg              | Not available | Not available | Not available |

  # FISB-16 AC1, AC3 (CD-05). Other evidence types are out of scope for FISB-16
  Scenario Outline: Documents insights links to each catch certificate of a consignment with <count> certificate(s)
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    Then the Documents insights lists the catch certificates of consignment "<reference>" as the links "<certificates>"

    Examples:
      | reference      | count | certificates                                                                            |
      | {grimsby}      | 1     | {grimsby:certificate 1}                                                                 |
      | {grimsbyMulti} | 3     | {grimsbyMulti:certificate 1}, {grimsbyMulti:certificate 2}, {grimsbyMulti:certificate 3} |

  # FISB-16 AC2 (CD-06). The history content is defined by FISB-210
  Scenario: View previous changes opens the notification history of the consignment
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    When I select "View previous changes" in the Recent changes section
    Then the notification history of consignment "{grimsby}" is displayed

  # FISB-16 AC3 (CD-07). The evidence summary content is defined by FISB-209 and checked in evidence-summary.feature
  Scenario Outline: Selecting catch certificate <certificate> opens its evidence summary
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    When I select catch certificate "<certificate>" in the Documents insights
    Then the evidence summary of catch certificate "<certificate>" for consignment "<reference>" is displayed

    Examples:
      | reference      | certificate                  |
      | {grimsby}      | {grimsby:certificate 1}      |
      | {grimsbyMulti} | {grimsbyMulti:certificate 3} |

  # FISB-16 overview, permission-bound journey (CD-09). FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: Requesting the <page> page directly without a session redirects to sign-in
    When I request the <page> page of consignment "{grimsby}" directly
    Then the response redirects to sign-in

    Examples:
      | page                                                           |
      | consignment details                                            |
      | notification history                                           |
      | catch certificate {grimsby:certificate 1}                      |
      | original document of catch certificate {grimsby:certificate 1} |

  # FISB-16 permission-bound journey (CD-11): a rejected sign-in must not leave a usable session.
  # FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: A user without the PHA role cannot open the <page> page of a consignment
    Given I am on the inspector sign in page
    When I try to sign in as "Oliver Cooper"
    Then I see a 403 forbidden error
    When I request the <page> page of consignment "{grimsby}" directly
    Then the response is forbidden and shows no consignment details

    Examples:
      | page                                                           |
      | consignment details                                            |
      | notification history                                           |
      | catch certificate {grimsby:certificate 1}                      |
      | original document of catch certificate {grimsby:certificate 1} |

  # FISB-16 permission-bound journey, inspector access is limited to the PHA's port (CD-10). The backend
  # refuses another port's consignment with 403 Forbidden (trade-imports-fish-be inspection API).
  # Opening the user's own consignment afterwards shows the refusal is caused by the port, not a broken page.
  # FISB-209 AC2 (EV-06) adds the original document
  Scenario Outline: <user> cannot open the <page> page of another port's consignment
    Given I am signed in to the inspector service as "<user>"
    When I open the <page> page of consignment "<other port reference>"
    Then the page is forbidden and shows no consignment details
    And I open consignment "<own reference>"

    Examples:
      | user             | page                                                           | other port reference | own reference |
      | Mark Baker       | consignment details                                            | {dover}              | {grimsby}     |
      | Mark Baker       | notification history                                           | {dover}              | {grimsby}     |
      | Mark Baker       | catch certificate {dover:certificate 1}                        | {dover}              | {grimsby}     |
      | Mark Baker       | original document of catch certificate {dover:certificate 1}   | {dover}              | {grimsby}     |
      | Tamsin Carpenter | consignment details                                            | {grimsby}            | {dover}       |
      | Tamsin Carpenter | notification history                                           | {grimsby}            | {dover}       |
      | Tamsin Carpenter | catch certificate {grimsby:certificate 1}                      | {grimsby}            | {dover}       |
      | Tamsin Carpenter | original document of catch certificate {grimsby:certificate 1} | {grimsby}            | {dover}       |

  # FISB-16 AC1 (CD-12). The importer service requires an arrival time, so no consignment can be
  # submitted without one
  @fixme
  Scenario: The estimated arrival shows the date alone when a consignment has no arrival time
    Given I am signed in to the inspector service as "Mark Baker"
    When I open consignment "GB-IUU-2026-11003" and record the response date
    Then the consignment arrives 105 days from the response date with no arrival time at port "Grimsby"
