import type { MenuProduct } from "./model";

const databaseName = "buzzer-menu";
const storeName = "products";

function openMenu(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function menuTransaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, result: (value: T) => void, fail: (error: Error) => void) => void): Promise<T> {
  const database = await openMenu();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      let value: T;
      let failure: Error | undefined;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Menu storage was interrupted."));
      run(transaction.objectStore(storeName), (result) => { value = result; }, (error) => {
        failure = error;
        transaction.abort();
      });
    });
  } finally {
    database.close();
  }
}

export function readMenu() {
  return menuTransaction<MenuProduct[]>("readonly", (store, result) => {
    const request = store.getAll();
    request.onsuccess = () => result((request.result as MenuProduct[]).sort((a, b) => a.name.localeCompare(b.name)));
  });
}

export function saveMenuProduct(product: MenuProduct, previousRevision?: number) {
  return menuTransaction<void>("readwrite", (store, result, fail) => {
    if (previousRevision === undefined) {
      store.add(product);
      return;
    }
    const request = store.get(product.id);
    request.onsuccess = () => {
      if (request.result?.revision !== previousRevision) {
        fail(new Error("This product changed in another tab. Reopen Manage menu to see the latest version."));
        return;
      }
      store.put(product);
    };
  });
}

export function deleteMenuProduct(product: MenuProduct) {
  return menuTransaction<void>("readwrite", (store, result, fail) => {
    const request = store.get(product.id);
    request.onsuccess = () => {
      if (request.result?.revision !== product.revision) {
        fail(new Error("This product changed in another tab. Reopen Manage menu to see the latest version."));
        return;
      }
      store.delete(product.id);
    };
  });
}
