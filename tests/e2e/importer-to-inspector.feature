Feature: Importer to inspector end-to-end journey

  # E2E-01 of the approved Automation Assessment & Plan (23/12/2026). The importer's port of entry
  # decides which port health authority (PHA) works on a notification. The inspector at that PHA
  # retrieves it and checks it against its supporting documents (FISB-16 AC1 and AC3, FISB-209 AC2).
  # The importer steps run in `page`; the inspector works in a separate browser session.
  # Each run submits a new notification for Alder Foods Ltd, which stays in the environment.
  # Detailed page behaviour is covered in tests/importer/ and tests/inspector/, so is not repeated here.
  Scenario: A notification submitted by an importer reaches the inspector at its port of entry with the details entered
    Given I am signed in as "Oliver Cooper"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I select the port of entry "Grimsby"
    And I enter the arrival date of "tomorrow"
    And I enter the arrival time hour "09" minute "30"
    And I select "France" as the country of export
    And I save and continue
    And I am redirected to commodity details
    And I add commodity code "03019985", species "Rock cook" and weight "750"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information
    And I save and continue
    And I am on the declaration page
    And I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When the inspector "Mark Baker" signs in to the inspector service
    And the inspector searches the "Active" tab for my notification
    And the inspector opens my notification from the "Active" results
    Then the inspector sees my notification with the status "In progress"
    And the inspector sees the arrival date I entered, at "9:30 am" at port "Grimsby"
    And the inspector sees these consignment summary values:
      | summary           | value           | detail    |
      | Importer          | Alder Foods Ltd |           |
      | Declared weight   | 750 kg          | Rock cook |
      | Exporting country | France          |           |
    And the inspector sees these commodity weight comparison rows:
      | Code     | Species                               | Weight on declaration | Weight on CC  | Weight on PS  | Weight on NMD |
      | 03019985 | Rock cook (Centrolabrus exoletus) ENX | 750 kg                | Not available | Not available | Not available |
      | 03019985 | Total                                 | 750 kg                | Not available | Not available | Not available |
    And the inspector sees 1 catch certificate linked in the Documents insights
    When the inspector selects the catch certificate in the Documents insights
    Then the inspector sees the evidence summary of the catch certificate for my notification
    When the inspector selects View original document
    Then the original document of the catch certificate opens in a new inspector tab
