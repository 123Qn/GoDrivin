import * as SecureStore from "expo-secure-store";
export type GuestProfile = {
    firstName: string;
    lastName: string;
    phone: string;
    address: string;
};

export const EMPTY_GUEST_PROFILE: GuestProfile = {
    firstName: "",
    lastName: "",
    phone: "",
    address: "",
};

function makeKey(accountId: string): string {
    const safeId = accountId.replace("@", "_");
    return "guestProfile_" + safeId;
}

export async function loadGuestProfile(
    accountId?: string | null,
): Promise<GuestProfile> {
    // Not logged in -> nothing to load
    if (!accountId) {
        return EMPTY_GUEST_PROFILE;
    }

    try {
        // Read the saved text from the phone
        const savedText = await SecureStore.getItemAsync(makeKey(accountId));

        if (savedText === null) {
            return EMPTY_GUEST_PROFILE;
        }
        // Turn the text back into an object
        const savedProfile = JSON.parse(savedText);
        return { ...EMPTY_GUEST_PROFILE, ...savedProfile };
    } catch (error) {
        console.log("Could not load guest profile:", error);
        return EMPTY_GUEST_PROFILE;
    }
}
// 5) Save the profile for an account
export async function saveGuestProfile(
    accountId: string | null | undefined,
    profile: GuestProfile,
): Promise<void> {
    // Not logged in we don't know whose profile this is, so don't save
    if (!accountId) {
        return;
    }
    // SecureStore can only store text, so turn the object into text first
    const text = JSON.stringify(profile);
    await SecureStore.setItemAsync(makeKey(accountId), text);
}
export function splitName(fullName?: string | null) {
    if (!fullName) {
        return { firstName: "", lastName: "" };
    }
    const words = fullName.trim().split(" ");

    const firstName = words[0]; // first word
    const lastName = words.slice(1).join(" "); // all the other words

    return { firstName, lastName };
}
export function sanitizePhone(value: string): string {
    const allowed = "0123456789 -+";
    let result = "";

    for (const char of value) {
        if (allowed.includes(char)) {
            result = result + char;
        }
    }

    return result;
}

export function isValidPhone(value: string): boolean {
    if (value.trim() === "") {
        return true;
    }

    let digitCount = 0;
    for (const char of value) {
        if (char >= "0" && char <= "9") {
            digitCount = digitCount + 1;
        }
    }
    return digitCount >= 8 && digitCount <= 15;
}
