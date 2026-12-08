# Sign-in with a shared admin key

For teams where people don't have their own API keys, an administrator saves one
admin API key on the device in **Server settings**. After that, people sign in with only
their Maximo **user ID**.

## How it works

1. **Server setup (once per device).** You enter the Manage URL and the API key of an
   admin or integration user. The app checks the key with `GET /maximo/api/whoami` and
   saves both on the device. The key never goes into the APK or the app's code.
2. **Sign-in.** A user enters their user ID. With the admin key, the app creates a
   12-hour API key for that user:
   `POST /maximo/api/os/mxapiapikey {"userid": "<USER>", "expiration": 720}`.
   If the user already has a key, Maximo refuses to create a second one, so the app reads
   and reuses the existing key.
3. **Working as the user.** Every other call uses the user's key. Maximo applies that
   user's security groups and site access, and new records and status changes show the
   real user.
4. **Sites.** The app calls the `MXMOBILE_PROFILE` automation script, which returns the
   user's authorized sites, and shows a site picker. Lists, counts and new service
   requests follow the chosen site. **All my sites** removes the site filter, and Maximo
   still limits results to the sites the user is authorized for. Without the script, the
   app uses the user's default site.
5. **Sign-out.** The app deletes the key it created. A reused key is left alone.

## Risks you accept with this setup

- **There is no password check.** On MAS, Maximo has no API that verifies a user's
  password with an API key. Anyone who knows a user ID can sign in as that user on a
  device that has the server setup. Use it only on company-managed devices, or use
  personal API keys or MAS single sign-on.
- **The admin key is stored on the device**, in the app's private storage. Someone with
  full access to the phone could pull it out. Use a dedicated integration user with only
  the rights it needs, instead of MAXADMIN, and rotate the key if a device is lost.
  **Remove server setup from this device** in Server settings deletes the key from the
  device.

## Maximo setup

1. **Admin/integration user.** Its security group needs access to the `MXAPIAPIKEY`
   object structure (create, read and delete), and the user must be allowed to manage API
   keys for others. MAXADMIN can do all of this already.
2. **MXAPIAPIKEY.** In *Object Structures*, open MXAPIAPIKEY and check that the `APIKEY`
   attribute is not excluded or restricted. The app needs to read the new key's value.
3. **Site list script (recommended).** Create the automation script `MXMOBILE_PROFILE`
   from [maximo/MXMOBILE_PROFILE.py](maximo/MXMOBILE_PROFILE.py). The steps are at the
   top of the file.
4. **Users.** Each user needs the usual access to the object structures the app uses:
   MXAPISR, MXAPIWO, MXAPIASSET, MXAPIOPERLOC, MXAPIPR and MXAPIPO.
