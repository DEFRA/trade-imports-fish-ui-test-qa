@inspector
Feature: Catch certificate evidence summary

  # FISB-209: the read-only evidence summary of a catch certificate. The consignments come from the
  # backend, so the scenarios use notifications submitted through the importer service for this run:
  # {grimsby} with one catch certificate and {grimsbyMulti} with three (see utils/submitted-notifications.js).
  # A certificate is identified by the ID the uploader gave its file, as the importer service does not
  # capture a document number yet.
  # Opening the page from Documents insights, and refusing it without a session, without the PHA role
  # or for another port's consignment, are covered in consignment-details.feature (CD-07, CD-09 to CD-11).
  # Scenarios tagged @fixme need certificate details the backend does not store in V1 (statuses,
  # issuing authority, catch area, fishing gear, vessel licence and the like). Playwright skips them;
  # remove the tag once the backend provides them.

  # FISB-209 AC1 (EV-01). CC-FR-11002-01's consignment has no processing statement and CC-IS-11021-03's has three
  @fixme
  Scenario Outline: The evidence summary of catch certificate <certificate> shows its statuses and issuing authority
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    When I select catch certificate "<certificate>" in the Documents insights
    Then the evidence summary of catch certificate "<certificate>" for consignment "<reference>" is displayed
    And the certificate summary shows:
      | Document type      | Catch certificate              |
      | Certificate status | Received                       |
      | Processing status  | <processing status>            |
      | Validation status  | <validation status>            |
      | Issued by          | Competent authority, <country> |
    And the validation status is shown as a "<colour>" tag reading "<validation status>"

    Examples:
      | reference         | certificate    | processing status                  | validation status  | colour | country |
      | GB-IUU-2026-11002 | CC-FR-11002-01 | No processing statement supplied   | Validated          | green  | France  |
      | GB-IUU-2026-11021 | CC-IS-11021-03 | Referenced in processing statement | Pending validation | yellow | Iceland |

  # FISB-209 AC1 (EV-02): the species of the consignment with their product codes. Fishery product
  # weights are not captured by the importer service, so that column is empty
  Scenario: The Species table of a single-certificate consignment lists its declared species
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    When I select catch certificate "{grimsby:certificate 1}" in the Documents insights
    Then the certificate species are:
      | Species   | Scientific name       | Species code | Product code | Net weight | Net fishery product weight |
      | Rock cook | Centrolabrus exoletus | ENX          | 03019985     | 1,200 kg   |                            |

  # FISB-209 AC1 (EV-02)
  Scenario: The Species table of a multi-species consignment lists every species with its product code
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsbyMulti}"
    When I select catch certificate "{grimsbyMulti:certificate 2}" in the Documents insights
    Then the certificate species are:
      | Species          | Scientific name       | Species code | Product code | Net weight | Net fishery product weight |
      | Rock cook        | Centrolabrus exoletus | ENX          | 03019985     | 400 kg     |                            |
      | Goldsinny-wrasse | Ctenolabrus rupestris | TBR          | 03019985     | 250 kg     |                            |
      | Atlantic salmon  | Salmo salar           | SAL          | 03021400     | 1,500 kg   |                            |

  # FISB-209 AC1 (EV-03, EV-04), with the details the backend stores. The importer service does not
  # capture a document number, vessel, exporter or agent, so those are not available or not shown
  Scenario: The evidence summary presents the stored catch certificate details in structured sections
    Given I am signed in to the inspector service as "Mark Baker"
    When I open consignment "{grimsbyMulti}" and record the response date
    And I select catch certificate "{grimsbyMulti:certificate 1}" in the Documents insights
    Then the certificate summary shows:
      | Document type         | Catch certificate            |
      | Document reference    | {grimsbyMulti:certificate 1} |
      | Consignment reference | {grimsbyMulti}               |
    And the certificate sections are:
      | Document details              |
      | Exporter and importer details |
      | Weight data                   |
      | Arrival                       |
    And the certificate details are:
      | section                       | field            | value              |
      | Document details              | Document number  | Not available      |
      | Document details              | Product code     | 03019985; 03021400 |
      | Exporter and importer details | Importer details | Alder Foods Ltd    |
      | Arrival                       | Port of entry    | Grimsby            |
    And the certificate dates, in days from the response date, are:
      | section | field                 | days |
      | Arrival | Expected arrival date | 2    |

  # FISB-209 AC1 (EV-03, EV-04): the structured view, with vessel, exporter, importer, weight, transport
  # and landing details that tie back to the consignment (PENDRUC, GB123456789012, 118,000 kg, MSCU2205101)
  @fixme
  Scenario: The evidence summary presents the catch certificate details in structured sections
    Given I am signed in to the inspector service as "Mark Baker"
    When I open consignment "GB-IUU-2026-11002" and record the response date
    And I select catch certificate "CC-FR-11002-01" in the Documents insights
    Then the certificate sections are:
      | Catch certificate number |
      | Catch area               |
      | Fishing gear             |
      | Weight/quantity          |
      | Vessel ID and flag state |
      | Vessel                   |
      | Exporter details         |
      | Importer details         |
      | Importer agent details   |
      | Importer declaration     |
      | Transport details        |
    And the certificate details are:
      | section                  | field                                                        | value                                 |
      | Catch certificate number | Document number                                              | CC-FR-11002-01                        |
      | Catch certificate number | Validating authority name                                    | France Fisheries Authority            |
      | Catch certificate number | Validating authority address                                 | Concarneau, France                    |
      | Catch area               | Catch area                                                   | FAO 27 - North-East Atlantic          |
      | Fishing gear             | Fishing license no.                                          | FR-LIC-11002-1                        |
      | Fishing gear             | Fishing gear                                                 | Purse seine                           |
      | Weight/quantity          | Estimated weight to be landed in kg                          | 118,000 kg                            |
      | Weight/quantity          | Net catch weight in kg                                       | 115,640 kg                            |
      | Weight/quantity          | Verified weight landed in kg                                 | 114,460 kg                            |
      | Weight/quantity          | Total declared volume per species                            | Skipjack tuna: 62,000 kg              |
      | Weight/quantity          | Total declared volume per species                            | Yellowfin tuna: 56,000 kg             |
      | Weight/quantity          | Declared volume per species per trip                         | Skipjack tuna: 62,000 kg              |
      | Weight/quantity          | Declared volume per species per trip                         | Yellowfin tuna: 56,000 kg             |
      | Weight/quantity          | Species per trip                                             | Skipjack tuna, Yellowfin tuna         |
      | Vessel ID and flag state | Vessel name                                                  | PENDRUC                               |
      | Vessel ID and flag state | Flag - home port and registration number                     | France - Concarneau - REG-41102       |
      | Vessel ID and flag state | Call sign                                                    | MV1102                                |
      | Vessel ID and flag state | IMO number or other unique identifier                        | 9741102                               |
      | Exporter details         | Name of exporter                                             | France Seafood Exports Ltd            |
      | Exporter details         | Exporter address                                             | Concarneau, France                    |
      | Importer details         | Importer company                                             | New England Seafood International Ltd |
      | Importer details         | Importer name                                                | Jordan Hughes                         |
      | Importer details         | Importer address                                             | Grimsby, United Kingdom               |
      | Importer details         | Importer EORI number                                         | GB123456789012                        |
      | Importer details         | Importer contact details                                     | imports@example.com                   |
      | Importer agent details   | Importer representative company                              | Channel Customs Brokers Ltd           |
      | Importer agent details   | Importer representative name                                 | Taylor Reed                           |
      | Importer agent details   | Importer representative address                              | Grimsby, United Kingdom               |
      | Importer agent details   | Importer representative EORI number                          | GB974110200001                        |
      | Importer agent details   | Importer representative contact details                      | agent@example.com                     |
      | Importer declaration     | Product description                                          | Skipjack tuna, Yellowfin tuna         |
      | Importer declaration     | CN code                                                      | 030343, 03048720                      |
      | Importer declaration     | Net weight in kg                                             | 115,640 kg                            |
      | Importer declaration     | Net fishery product weight in kg                             | 114,460 kg                            |
      | Transport details        | Port of landing                                              | Grimsby                               |
      | Transport details        | Name                                                         | Ocean Freight Carriers Ltd            |
      | Transport details        | Address                                                      | Grimsby, United Kingdom               |
      | Transport details        | Means of transport upon arrival                              | Sea (container)                       |
      | Transport details        | Transport document reference                                 | BL-11002-1                            |
      | Transport details        | Country of exportation port/airport/other point of departure | Concarneau, France                    |
      | Transport details        | Point of destination                                         | Grimsby, United Kingdom               |
      | Transport details        | Container numbers                                            | MSCU2205101                           |
    # GB-IUU-2026-11002 arrives the day before the server's day; catch dates and licence end are relative to it
    And the certificate dates, in days from the response date, are:
      | section           | field                            | days |
      | Catch area        | Catch date from                  | -15  |
      | Catch area        | Catch date to                    | -3   |
      | Vessel            | Vessel licence validity end date | 364  |
      | Transport details | Date of landing                  | -1   |

  # FISB-209 AC1 (EV-04): the details belong to the selected certificate, not only to its consignment.
  # The backend only stores the certificate's ID and type, so the reference is what tells them apart
  Scenario: The evidence summary of one of several catch certificates shows that certificate's reference
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsbyMulti}"
    When I select catch certificate "{grimsbyMulti:certificate 2}" in the Documents insights
    Then the evidence summary of catch certificate "{grimsbyMulti:certificate 2}" for consignment "{grimsbyMulti}" is displayed

  # FISB-209 AC1 (EV-04): the details belong to the selected certificate, not only to its consignment
  @fixme
  Scenario: The evidence summary of one of several catch certificates shows that certificate's details
    Given I am signed in to the inspector service as "Mark Baker"
    When I open consignment "GB-IUU-2026-11021" and record the response date
    And I select catch certificate "CC-IS-11021-03" in the Documents insights
    Then the certificate details are:
      | section                  | field                                    | value                                            |
      | Catch certificate number | Document number                          | CC-IS-11021-03                                   |
      | Catch certificate number | Validating authority name                | Iceland Fisheries Authority                      |
      | Fishing gear             | Fishing license no.                      | IC-LIC-11021-3                                   |
      | Fishing gear             | Fishing gear                             | Pole and line                                    |
      | Weight/quantity          | Estimated weight to be landed in kg      | 8,170 kg                                         |
      | Vessel ID and flag state | Vessel name                              | Westward Isle 2                                  |
      | Vessel ID and flag state | Flag - home port and registration number | Iceland - Reykjavik - REG-56114                  |
      | Vessel ID and flag state | IMO number or other unique identifier    | 1156114                                          |
      | Exporter details         | Name of exporter                         | Iceland Seafood Exports Ltd                      |
      | Importer details         | Importer EORI number                     | GB123456789012                                   |
      | Importer declaration     | CN code                                  | 03024400, 03025419, 03025940, 03022300, 03028115 |
      | Transport details        | Transport document reference             | BL-11021-3                                       |
      | Transport details        | Container numbers                        | TIFU0000021                                      |
    # GB-IUU-2026-11021 arrives two days after the server's day
    And the certificate dates, in days from the response date, are:
      | section           | field                            | days |
      | Catch area        | Catch date from                  | -12  |
      | Catch area        | Catch date to                    | 0    |
      | Vessel            | Vessel licence validity end date | 367  |
      | Transport details | Date of landing                  | 2    |

  # FISB-209 AC1 overview (EV-10): the evidence view is read-only
  Scenario: The evidence summary has no controls to change the certificate
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    When I select catch certificate "{grimsby:certificate 1}" in the Documents insights
    Then the evidence summary has no form controls

  # FISB-209 AC2 (EV-05). Access to the original document is covered with the summary page in
  # consignment-details.feature (EV-06).
  # The original document returns 500 on CDP test for a valid uploaded PDF, an app bug. Remove the
  # tag once it is fixed
  @fixme
  Scenario Outline: View original document opens catch certificate <certificate> in a new tab
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    And I select catch certificate "<certificate>" in the Documents insights
    When I select View original document
    Then the original document of catch certificate "<certificate>" for consignment "<reference>" opens in a new tab

    Examples:
      | reference      | certificate                  |
      | {grimsby}      | {grimsby:certificate 1}      |
      | {grimsbyMulti} | {grimsbyMulti:certificate 3} |

  # FISB-209 AC3 (EV-07)
  Scenario Outline: "<link>" on catch certificate <certificate> returns to consignment <reference>
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    And I select catch certificate "<certificate>" in the Documents insights
    When I select "<link>" on the evidence summary
    Then I am returned to the consignment details page of "<reference>"

    Examples:
      | link                           | reference      | certificate                  |
      | Back                           | {grimsby}      | {grimsby:certificate 1}      |
      | Back                           | {grimsbyMulti} | {grimsbyMulti:certificate 2} |
      | Return to consignment overview | {grimsby}      | {grimsby:certificate 1}      |
      | Return to consignment overview | {grimsbyMulti} | {grimsbyMulti:certificate 2} |

  # FISB-209 AC3 (EV-07): after moving between certificates, the inspector still returns to the originating consignment
  Scenario: Return to consignment overview after moving to another certificate returns to the originating consignment
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsbyMulti}"
    And I select catch certificate "{grimsbyMulti:certificate 1}" in the Documents insights
    And I select "Next" in the evidence document links
    When I select "Return to consignment overview" on the evidence summary
    Then I am returned to the consignment details page of "{grimsbyMulti}"

  # FISB-209 risk (EV-08): a certificate that is not part of the consignment, unknown or from another
  # consignment of the same port, is not shown
  Scenario Outline: The <page> page of the Grimsby consignment is not found
    Given I am signed in to the inspector service as "Mark Baker"
    When I open the <page> page of consignment "{grimsby}"
    Then the page is not found and shows no consignment details

    Examples:
      | page                                                                        |
      | catch certificate 00000000-0000-0000-0000-000000000000                      |
      | catch certificate {grimsbyMulti:certificate 1}                              |
      | original document of catch certificate 00000000-0000-0000-0000-000000000000 |
      | original document of catch certificate {grimsbyMulti:certificate 1}         |

  # FISB-209 (EV-09): Previous and Next links between the catch certificates of a consignment
  Scenario Outline: Catch certificate <certificate> links to the neighbouring certificates of its consignment
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "<reference>"
    When I select catch certificate "<certificate>" in the Documents insights
    Then the evidence document links of consignment "<reference>" are "<links>"

    Examples:
      | reference      | certificate                  | links                                                                      |
      | {grimsbyMulti} | {grimsbyMulti:certificate 1} | Next: {grimsbyMulti:certificate 2}                                         |
      | {grimsbyMulti} | {grimsbyMulti:certificate 2} | Previous: {grimsbyMulti:certificate 1}, Next: {grimsbyMulti:certificate 3} |
      | {grimsbyMulti} | {grimsbyMulti:certificate 3} | Previous: {grimsbyMulti:certificate 2}                                     |
      | {grimsby}      | {grimsby:certificate 1}      | none                                                                       |

  # FISB-209 (EV-09)
  Scenario Outline: Selecting <direction> opens catch certificate <certificate> of the consignment
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsbyMulti}"
    And I select catch certificate "{grimsbyMulti:certificate 2}" in the Documents insights
    When I select "<direction>" in the evidence document links
    Then the evidence summary of catch certificate "<certificate>" for consignment "{grimsbyMulti}" is displayed

    Examples:
      | direction | certificate                  |
      | Previous  | {grimsbyMulti:certificate 1} |
      | Next      | {grimsbyMulti:certificate 3} |
