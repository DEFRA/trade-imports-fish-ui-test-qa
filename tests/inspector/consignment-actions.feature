@inspector
Feature: Consignment actions

  # FISB-17: the Actions section on the consignment details page. It captures an action only:
  # nothing is saved, so every scenario can use the same Grimsby consignment, {grimsby}, submitted
  # through the importer service (see utils/submitted-notifications.js)

  Background:
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"

  # FISB-17 AC1. The Evidence section is commented out of the page while consignments come from the
  # backend (trade-imports-fish-inspection-fe#37), so the Actions follow Commodity weight comparison
  Scenario: The Actions section shows the primary actions beneath the consignment details
    Then the Actions section is displayed beneath the "Commodity weight comparison" section
    And the visible actions are:
      | Issue a decision                  |
      | Move to document under assessment |
      | Add note                          |
    And the "Show more options" control is visible in the Actions section

  # FISB-17 AC2
  Scenario: Issuing a decision shows the documentary check outcomes and only one can be selected
    Then the documentary check outcomes are not displayed
    When I select the "Issue a decision" action
    Then the documentary check outcomes are:
      | Satisfactory                        |
      | Satisfactory following intervention |
      | Not satisfactory                    |
    When I select the "Satisfactory" outcome
    And I select the "Not satisfactory" outcome
    Then only the "Not satisfactory" outcome is selected

  # FISB-17 AC3
  Scenario: Show more options reveals the additional actions and only one action can be selected
    When I select "Show more options" in the Actions section
    Then the visible actions are:
      | Issue a decision                  |
      | Move to document under assessment |
      | Add note                          |
      | Request more information          |
      | Request advice from MMO           |
      | Move to physical inspection       |
      | Move to appeal review             |
      | Refer to enforcement              |
      | Archive notification              |
    And the "Show less" control is visible in the Actions section
    And the "Show more options" control is not visible in the Actions section
    When I select the "Issue a decision" action
    And I select the "Request more information" action
    Then only the "Request more information" action is selected
    When I select the "Archive notification" action
    Then only the "Archive notification" action is selected

  # FISB-17 AC4
  # No additional action is selected, because the app keeps them expanded while one is (open question)
  Scenario: Show less hides the additional actions
    When I select "Show more options" in the Actions section
    And I select "Show less" in the Actions section
    Then the visible actions are:
      | Issue a decision                  |
      | Move to document under assessment |
      | Add note                          |
    And the "Show more options" control is visible in the Actions section
    And the "Show less" control is not visible in the Actions section

  # FISB-17 AC4, agreed with QA: an additional action cannot be hidden while it is selected
  Scenario: Show less is not offered while an additional action is selected
    When I select "Show more options" in the Actions section
    And I select the "Refer to enforcement" action
    Then the "Show less" control is not visible in the Actions section
    And the visible actions are:
      | Issue a decision                  |
      | Move to document under assessment |
      | Add note                          |
      | Request more information          |
      | Request advice from MMO           |
      | Move to physical inspection       |
      | Move to appeal review             |
      | Refer to enforcement              |
      | Archive notification              |
    And only the "Refer to enforcement" action is selected

  # FISB-17 AC2, agreed with QA: an outcome only applies while "Issue a decision" is selected
  Scenario: Choosing another action clears the documentary check outcome
    When I select the "Issue a decision" action
    And I select the "Satisfactory" outcome
    And I select the "Add note" action
    And I select the "Issue a decision" action
    Then no documentary check outcome is selected

  # FISB-17 AC5
  Scenario: Notes stay in the Notes field until the user changes or clears them
    When I enter "Catch certificate checked against the declared species." in the Notes field
    And I select the "Issue a decision" action
    And I select the "Satisfactory" outcome
    And I select "Show more options" in the Actions section
    And I select the "Add note" action
    And I select "Show less" in the Actions section
    Then the Notes field contains "Catch certificate checked against the declared species."
    When I enter "Weights confirmed with the importer." in the Notes field
    Then the Notes field contains "Weights confirmed with the importer."
    When I clear the Notes field
    Then the Notes field is empty

  # FISB-17 AC5, agreed with QA: notes are kept as a draft in the browser tab
  Scenario: Notes survive a page refresh
    When I enter "Catch certificate checked against the declared species." in the Notes field
    And I reload the page
    Then the Notes field contains "Catch certificate checked against the declared species."

  # FISB-17 AC5, agreed with QA: signing out removes the draft so the next user does not see it
  Scenario: Signing out clears the notes draft
    When I enter "Catch certificate checked against the declared species." in the Notes field
    And I sign out from my inspector account
    And I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"
    Then the Notes field is empty

  # FISB-17 AC6
  Scenario: The decision confirmation can be selected and deselected once an outcome is chosen
    When I select the "Issue a decision" action
    Then the decision confirmation is not displayed
    When I select the "Not satisfactory" outcome
    Then the decision confirmation says "I confirm this records the outcome of my IUU control check and that the decision will be shared with the importer."
    When I select the decision confirmation
    Then the decision confirmation is selected
    When I deselect the decision confirmation
    Then the decision confirmation is not selected

  # FISB-17 AC7
  # The banner text was agreed from CDP test; no database or notification check exists, so
  # the unchanged status and recent changes are the visible evidence that nothing was processed
  Scenario: Submitting a completed decision captures the action without changing the consignment
    Given I record the consignment status and recent changes
    When I select the "Issue a decision" action
    And I select the "Satisfactory following intervention" outcome
    And I enter "Documents reviewed. Importer corrected the declared weight." in the Notes field
    And I select the decision confirmation
    And I submit the action
    Then the success banner says "Action captured for {grimsby}. The actions form is a work in progress feature, so no changes were made to the consignment."
    And the consignment status and recent changes are unchanged
    When I am on the inspector dashboard
    And I search the "Active" tab for "{grimsby}"
    Then notification "{grimsby}" in the "Active" results still shows the recorded status
