@inspector
Feature: Consignment action validation

  # FISB-17: validation rules for the Actions section, agreed with QA as requirements.
  # The error text comes from the app and is provisional until content review.
  # Nothing is saved, so every scenario can use the same Grimsby consignment, {grimsby}, submitted
  # through the importer service (see utils/submitted-notifications.js)

  Background:
    Given I am signed in to the inspector service as "Mark Baker"
    And I open consignment "{grimsby}"

  Scenario: Submitting without choosing an action asks the user to choose one
    When I submit the action
    Then the error summary lists only "Select what you would like to do"
    And the only field error says "Select what you would like to do"

  Scenario Outline: "<action>" is captured once its required answers are complete
    When I select the "<action>" action
    And I give any other answers the "<action>" action requires
    And I enter "<notes>" in the Notes field
    And I submit the action
    Then the success banner says "Action captured for {grimsby}. The actions form is a work in progress feature, so no changes were made to the consignment."

    Examples:
      | action                            | notes                      |
      | Issue a decision                  | Documents reviewed.        |
      | Add note                          | Documents reviewed.        |
      | Request more information          | Please send the NMD.       |
      | Request advice from MMO           | Vessel licence query.      |
      | Move to physical inspection       | Weights need checking.     |
      | Move to appeal review             | Importer has appealed.     |
      | Refer to enforcement              | Suspected IUU catch.       |
      | Move to document under assessment |                            |
      | Archive notification              |                            |

  Scenario Outline: "<action>" needs notes
    When I select the "<action>" action
    And I give any other answers the "<action>" action requires
    And I submit the action
    Then the error summary lists only "Enter notes about this action"
    And the only field error says "Enter notes about this action"

    Examples:
      | action                      |
      | Issue a decision            |
      | Add note                    |
      | Request more information    |
      | Request advice from MMO     |
      | Move to physical inspection |
      | Move to appeal review       |
      | Refer to enforcement        |

  Scenario: Issuing a decision needs a documentary check outcome
    When I select the "Issue a decision" action
    And I enter "Documents reviewed." in the Notes field
    And I submit the action
    Then the error summary lists only "Select the documentary check outcome"
    And the only field error says "Select the documentary check outcome"

  Scenario: Issuing a decision needs the decision confirmation
    When I select the "Issue a decision" action
    And I select the "Satisfactory" outcome
    And I enter "Documents reviewed." in the Notes field
    And I submit the action
    Then the error summary lists only "Confirm that you are recording the outcome and sharing the decision with the importer"
    And the only field error says "Confirm that you are recording the outcome and sharing the decision with the importer"

  Scenario Outline: "<action>" needs its confirmation
    When I select the "<action>" action
    And I enter "Documents reviewed." in the Notes field
    And I submit the action
    Then the error summary lists only "<error>"
    And the only field error says "<error>"

    Examples:
      | action                   | error                                                                             |
      | Request more information | Confirm that the importer will be notified and can see your notes                 |
      | Refer to enforcement     | Confirm that this only changes the category and does not start enforcement action |

  Scenario: Notes of 1500 characters are accepted
    When I select the "Add note" action
    And I enter notes of 1500 characters in the Notes field
    And I submit the action
    Then the success banner says "Action captured for {grimsby}."

  Scenario: Notes over 1500 characters are blocked before the form is sent
    When I select the "Add note" action
    And I enter notes of 1501 characters in the Notes field
    And I submit the action
    Then the error summary lists only "Notes must be 1500 characters or fewer"
    And the error summary receives focus
    And the action for consignment "{grimsby}" is not submitted
