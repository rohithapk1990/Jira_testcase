"""
Playwright Test Script
Generated from Jira Story: KAN-5
Type: POSITIVE
Summary: [Positive] Make Payment
"""
import pytest
import allure
from playwright.sync_api import Page, expect

# Forces Pytest to run this script in a visible browser (headed mode)
@pytest.fixture(scope="session")
def browser_type_launch_args(browser_type_launch_args):
    return {
        **browser_type_launch_args,
        "headless": False,
        "slow_mo": 500  # slows down clicks so you can watch what happens
    }

def test_kan_5_positive(page: Page):

    """
    Test Steps:
    # 1. Navigate to the application.
    # 2. Provide valid inputs for all required fields.
    # 3. Submit the form / trigger the action.
    # [Story Description]
    # As a user, I want to pay securely so that I can confirm my order.
    """

    with allure.step("1. Navigate to the application"):
        page.goto("https://www.saucedemo.com/")
    
    with allure.step("2. Authenticate user"):
        page.locator("[data-test='username']").fill("standard_user")
        page.locator("[data-test='password']").fill("secret_sauce")
        page.locator("[data-test='login-button']").click()
    
    with allure.step("3. Add items to cart & proceed to checkout"):
        page.locator("[data-test='add-to-cart-sauce-labs-backpack']").click()
        page.locator(".shopping_cart_link").click()
        page.locator("[data-test='checkout']").click()
    
    with allure.step("4. Provide valid inputs for delivery"):
        page.locator("[data-test='firstName']").fill("John")
        page.locator("[data-test='lastName']").fill("Doe")
        page.locator("[data-test='postalCode']").fill("12345")
        page.locator("[data-test='continue']").click()
    
    with allure.step("5. Submit the form to make payment"):
        # Confirming the checkout order acts as making the payment in this flow
        page.locator("[data-test='finish']").click()
    
    with allure.step("6. Verify Expected Result: Success Response"):
        expect(page.locator(".complete-header")).to_have_text("Thank you for your order!")
        expect(page.locator("[data-test='back-to-products']")).to_be_visible()

